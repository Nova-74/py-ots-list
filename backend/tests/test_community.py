import json
from collections import Counter
from datetime import timedelta
from unittest.mock import Mock

import pytest
from django.core.management import call_command
from django.utils.timezone import now
from test_api import account, add, send

from directory import analytics, discord, views
from directory.management.commands import poll_discord
from directory.models import DiscordGuild, DiscordInvite, DiscordSample, Sample


@pytest.mark.parametrize(
    ("url", "code"),
    [
        ("", ""),
        ("https://discord.gg/Ab-1/?x=y", "Ab-1"),
        ("https://discord.com/invite/a", "a"),
        ("http://discord.gg/code", None),
        ("https://discord.gg.evil/code", None),
        ("https://discord.com/channels/x", None),
        ("https://discord.gg/../../x", None),
    ],
)
def test_validate_invite(url, code):
    if code is None:
        with pytest.raises(ValueError, match="invalid_discord"):
            discord.invite_code(url)
    else:
        assert discord.invite_code(url) == code


@pytest.mark.parametrize(
    ("status", "body", "retry_after", "expected"),
    [
        (
            200,
            {
                "type": 0,
                "guild": {"id": "88", "name": "Group"},
                "approximate_member_count": 12,
                "approximate_presence_count": 2,
            },
            None,
            ("verified", ("88", "Group", 12, 2)),
        ),
        (
            200,
            {
                "type": 0,
                "guild": {"id": "88"},
                "approximate_member_count": True,
                "approximate_presence_count": -1,
            },
            None,
            ("verified", ("88", "", None, None)),
        ),
        (200, {"type": 1}, None, ("expired", None)),
        (200, {"type": 0, "guild": []}, None, ("expired", None)),
        (200, {"type": 0, "guild": {"id": 1}}, None, ("retry", None)),
        (200, {"type": 0, "guild": {"id": "bad"}}, None, ("retry", None)),
        (200, b"x" * 32769, None, ("retry", None)),
        (200, b"bad", None, ("retry", None)),
        (404, {}, None, ("expired", None)),
        (302, {}, None, ("retry", None)),
        (429, {}, "1.4", ("limited", 2)),
        (429, {"retry_after": 0}, None, ("limited", 1)),
        (429, {"retry_after": "inf"}, None, ("limited", 60)),
        (429, {}, None, ("limited", 60)),
    ],
)
def test_invite_request_is_bounded_and_uses_documented_counts(
    monkeypatch, status, body, retry_after, expected
):
    response = Mock(status=status)
    response.read.return_value = body if isinstance(body, bytes) else json.dumps(body).encode()
    response.getheader.return_value = retry_after
    conn = Mock()
    conn.getresponse.return_value = response
    connect = Mock(return_value=conn)
    monkeypatch.setattr(discord.http.client, "HTTPSConnection", connect)
    assert discord.check_invite("Abc") == expected
    connect.assert_called_once_with("discord.com", timeout=5)
    assert conn.request.call_args.args == ("GET", "/api/v10/invites/Abc?with_counts=true")
    conn.close.assert_called_once()


@pytest.mark.django_db
def test_discord_listing_lifecycle_and_deduplicated_counts(client, monkeypatch, settings):
    settings.DEMO = False
    stamp = now()
    monkeypatch.setattr(views, "now", lambda: stamp)
    user = account()
    client.force_login(user)
    first = add(user, "first.example")
    second = add(user, "second.example")
    url = f"/api/servers/{first.id}/manage"
    assert send(client, url, {"discordInvite": "https://bad.test/a"}, method="patch").json() == {
        "error": "invalid_discord"
    }
    for row, code in [(first, "owner-one"), (second, "demo-owner-two")]:
        edited = send(
            client,
            f"/api/servers/{row.id}/manage",
            {"discordInvite": f"https://discord.com/invite/{code}"},
            method="patch",
        ).json()
        assert edited["discord"]["status"] == "pending"
        assert edited["discord"]["url"] == f"https://discord.gg/{code}"
        assert client.get(f"/api/servers/{row.id}").json()["discord"] is None
    assert client.get("/api/servers/mine").json()["items"][0]["discord"]["status"] == "pending"
    verify = Mock(return_value=("verified", ("42", "Shared", 123, 17)))
    monkeypatch.setattr(discord, "check_invite", verify)
    for invite in DiscordInvite.objects.all():
        discord.refresh_one(invite, stamp)
    assert client.get("/api/statistics").json()["discord"] == {
        "listings": 2,
        "communities": 1,
        "memberships": 123,
    }
    assert DiscordSample.objects.count() == 1
    rows = client.get("/api/servers", {"sort": "discordMembers"}).json()["items"]
    assert [row["discord"]["members"] for row in rows] == [123, 123]
    chart = client.get("/api/charts/discord").json()
    assert chart["communities"] == [{"id": "42", "name": "Shared", "members": 123}]
    assert chart["points"][-1]["online"] == 17
    assert client.get("/api/charts/discord", {"guild": "missing"}).status_code == 404

    invite = DiscordInvite.objects.get(pk="owner-one")
    verify.return_value = "limited", 120
    invite.next_check = stamp
    invite.save()
    discord.refresh_one(invite, stamp)
    invite.refresh_from_db()
    assert invite.next_check == stamp + timedelta(seconds=120)
    verify.return_value = "retry", None
    discord.refresh_one(invite, stamp)
    assert client.get(f"/api/servers/{first.id}").json()["discord"]["members"] == 123
    verify.return_value = "expired", None
    discord.refresh_one(invite, stamp)
    assert client.get(f"/api/servers/{first.id}").json()["discord"] is None
    assert send(client, url, {"description": "kept"}, method="patch").json()["discord"]["status"] == "expired"
    assert send(client, url, {"discordInvite": ""}, method="patch").json()["discord"] is None

    guild = DiscordGuild.objects.get(pk="42")
    guild.counted_at = stamp - timedelta(hours=25)
    guild.save()
    assert client.get(f"/api/servers/{second.id}").json()["discord"]["members"] is None
    assert client.get("/api/charts/discord").json() == {"communities": [], "guild": None, "points": []}
    verify.return_value = "verified", ("89", "No counts", None, None)
    discord.refresh_one(DiscordInvite.objects.get(pk="demo-owner-two"), stamp)
    assert client.get(f"/api/servers/{second.id}").json()["discord"]["checkedAt"] is None


@pytest.mark.django_db
def test_discord_worker_handles_demo_and_prunes(monkeypatch, settings):
    settings.DEMO = True
    stamp = now()
    row = add(account(), "one.example")
    discord.seed_community(row, stamp - timedelta(hours=2), 0)
    refresh = Mock(side_effect=AssertionError("demo must not contact Discord"))
    monkeypatch.setattr(discord, "check_invite", refresh)
    DiscordSample.objects.create(guild_id="demo-0", members=1, at=stamp - timedelta(days=31))
    call_command("poll_discord", "--once")
    assert not DiscordSample.objects.filter(members=1).exists()
    assert discord.invite_data(DiscordInvite.objects.get(pk="demo-0"), stamp)["url"] == "https://discord.com/"
    assert DiscordGuild.objects.get(pk="demo-0").counted_at >= stamp

    slept = []

    def stop_after_two(delay):
        slept.append(delay)
        if len(slept) == 2:
            raise InterruptedError

    monkeypatch.setattr(poll_discord.time, "sleep", stop_after_two)
    monkeypatch.setattr(poll_discord, "now", lambda: stamp)
    DiscordInvite.objects.update(next_check=stamp)
    with pytest.raises(InterruptedError):
        call_command("poll_discord")
    assert slept == [1, 15]


@pytest.mark.django_db
def test_reliability_distinguishes_checks_and_missing_intervals(client, monkeypatch):
    stamp = now().replace(minute=30, second=0, microsecond=0)
    monkeypatch.setattr(views, "now", lambda: stamp)
    row = add(account(), "checks.example", stamp - timedelta(hours=8))
    for i in range(14):
        Sample.objects.create(server=row, at=stamp - timedelta(minutes=i * 6), players=None if i == 0 else 15)
    data = client.get("/api/charts/reliability").json()["items"]
    assert data == [{"server_id": row.id, "name": "Atlas", "attempts": 15, "failures": 1}]
    points = client.get(f"/api/charts/checks/{row.id}").json()["points"]
    assert {point["success"] for point in points} == {None, False, True}
    assert client.get("/api/charts/checks/9999").status_code == 404


def test_surge_can_occur_while_net_declines_and_share_preserves_untracked():
    net, surge, drop = analytics.movement([50, 50, 10, 10, 80, 80, 5, 5], 2, range(8))
    assert net == -45
    assert surge == {"at": 4000, "before": 10.0, "after": 80.0, "change": 70}
    assert drop == -0.938
    assert analytics.movement([0, 0, 4, 4, 0, 0], 2, range(6))[2] == -1
    history = analytics.share_history(
        range(3),
        {
            0: Counter({None: 5}),
            1: Counter({None: 20, "15.25": 40, "8.6": 7, "": 5}),
        },
        1,
    )
    assert history["series"] == ["value:15.25", "other", "unreported", "untracked"]
    assert history["points"][0]["players"] == {}
    assert sum(history["points"][1]["players"].values()) == 72
