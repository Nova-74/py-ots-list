import importlib
import ipaddress
import json
from datetime import timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from django.apps import apps
from django.contrib.auth import get_user_model
from django.core import mail
from django.core.management import call_command
from django.db import DatabaseError, IntegrityError, connection
from django.test import Client, RequestFactory, override_settings
from django.utils.timezone import now

from directory import services, status, views
from directory.admin import site
from directory.models import RateWindow, Sample, Server, server_slug

PASSWORD = "test-Successful-Passphrase24"
RESULT = status.Status("Atlas", "PL", "15.25", "Canary 3.0", "https://server.example", "3", 0, 200, 30)
pytestmark = pytest.mark.django_db


def send(client, path, data, method="post", **kwargs):
    return getattr(client, method)(path, json.dumps(data), content_type="application/json", **kwargs)


def account():
    return get_user_model().objects.create_user(email="tester@example.com", password=PASSWORD)


def add(user, host, stamp=None):
    return services.publish(user, host, 7171, "Example", "open", RESULT, stamp or now())


def test_unique_listing_paths_and_collisions_across_the_directory(client):
    owner = account()
    first = add(owner, "first.example")
    first.name = "Łódź World"
    first.save(update_fields=["name"])
    lookup = "/api/servers/by-listing"
    assert client.get(f"{lookup}/lodz-world").json()["listing"] == "lodz-world"
    assert client.get(f"/api/servers/{first.pk}").json()["listing"] == "lodz-world"
    assert client.get(f"{lookup}/old-title-{first.pk}").json()["id"] == first.pk
    assert client.get(f"{lookup}/missing-title").json() == {"error": "not_found"}
    assert client.get(f"{lookup}/missing-title-9999").status_code == 404

    duplicate = add(owner, "second.example")
    duplicate.name = "lodz-world"
    duplicate.save()
    assert client.get(f"{lookup}/lodz-world").status_code == 404
    for server in (first, duplicate):
        listing = f"lodz-world--{server.pk}"
        assert client.get(f"{lookup}/{listing}").json()["id"] == server.pk
        (filtered,) = client.get("/api/servers", {"q": server.host}).json()["items"]
        assert filtered["listing"] == listing

    literal = add(owner, "third.example")
    literal.name = f"Łódź World {first.pk}"
    literal.save()
    assert client.get(f"{lookup}/lodz-world-{first.pk}").json()["id"] == literal.pk
    assert client.get(f"{lookup}/lodz-world--{first.pk}").json()["id"] == first.pk
    Server.objects.filter(pk=duplicate.pk).update(hidden=True)
    assert client.get(f"{lookup}/lodz-world").json()["id"] == first.pk
    assert client.get(f"{lookup}/lodz-world--{duplicate.pk}").status_code == 404
    literal.name = "Mine"
    literal.save(update_fields=["name"])
    assert client.get(f"{lookup}/mine").json()["listing"] == "mine"


def test_existing_servers_are_backfilled_and_special_names_get_safe_slugs():
    row = add(account(), "old.example")
    Server.objects.filter(pk=row.pk).update(slug="", name="Łódź — Mega World 2!")
    migration = importlib.import_module("directory.migrations.0003_server_slug")
    migration.backfill_slugs(apps, SimpleNamespace(connection=connection))
    row.refresh_from_db()
    assert row.slug == "lodz-mega-world-2"
    assert server_slug("123") == "server-123"
    assert server_slug("🐉") == "server"


def test_account_and_csrf():
    client = Client(enforce_csrf_checks=True)
    assert client.post("/api/account/sign-up").json() == {"error": "csrf"}
    token = client.get("/api/session").json()
    assert token["email"] is None
    created = send(
        client,
        "/api/account/sign-up",
        {
            "email": " Tester@example.com ",
            "password": PASSWORD,
        },
        HTTP_X_CSRFTOKEN=token["csrf"],
    )
    assert created.status_code == 201
    assert client.get("/api/session").json()["email"] == "tester@example.com"
    assert (
        send(client, "/api/account/sign-out", {}, HTTP_X_CSRFTOKEN=created.json()["csrf"]).json()["email"]
        is None
    )


def test_auth_validation(client):
    url = "/api/account/sign-up"
    assert client.get(url).status_code == 405
    assert client.post(url, {"email": "test"}).status_code == 415
    assert client.post(url, "{", content_type="application/json").json()["error"] == "invalid_input"
    assert send(client, url, []).json()["error"] == "invalid_input"
    assert send(client, url, {"email": []}).json()["error"] == "invalid_input"
    assert send(client, url, {"email": "x" * 255}).json()["error"] == "invalid_input"
    assert send(client, url, {"email": "hi"}).json()["error"] == "invalid_email"
    assert send(client, url, {"email": "a@example.com", "password": "123"}).json()["error"] == "weak_password"
    credentials = {"email": "tester@example.com", "password": PASSWORD}
    account()
    assert send(client, url, credentials).status_code == 409
    assert send(client, "/api/account/sign-in", {**credentials, "password": "incorrect"}).status_code == 401
    assert send(client, "/api/account/sign-in", credentials).json()["email"] == credentials["email"]
    with pytest.raises(ValueError):
        get_user_model().objects.create_user("")
    assert (
        get_user_model().objects.create_superuser(email="admin@example.com", password=PASSWORD).is_superuser
    )


def test_password_reset(client, monkeypatch):
    account()
    url = "/api/account/reset"
    confirm = "/api/account/reset/confirm"
    assert send(client, url, {"email": "unknown@example.com"}).json() == {"ok": True}
    assert not mail.outbox
    assert send(client, url, {"email": "tester@example.com"}, HTTP_ACCEPT_LANGUAGE="pl").json() == {
        "ok": True
    }
    assert "Zresetuj hasło" in mail.outbox[0].body
    from urllib.parse import parse_qs, urlsplit

    link = next(line for line in mail.outbox[0].body.splitlines() if line.startswith("http"))
    values = {key: value[0] for key, value in parse_qs(urlsplit(link).query).items()}
    assert send(client, confirm, {**values, "uid": "invalid", "password": PASSWORD}).status_code == 400
    assert send(client, confirm, {**values, "token": "invalid", "password": PASSWORD}).status_code == 400
    assert send(client, confirm, {**values, "password": "short"}).json()["error"] == "weak_password"
    assert send(client, confirm, {**values, "password": "Updated-Passphrase-2026!"}).json() == {"ok": True}
    assert send(client, confirm, {**values, "password": PASSWORD}).status_code == 400
    monkeypatch.setattr(
        views.PasswordResetForm, "save", lambda *args, **kwargs: (_ for _ in ()).throw(OSError())
    )
    with override_settings(PUBLIC_URL="https://ots.example"):
        assert send(client, url, {"email": "tester@example.com"}).status_code == 200


def test_password_reset_rejects_a_lost_update(client, monkeypatch):
    from django.contrib.auth.tokens import default_token_generator
    from django.db.models import QuerySet
    from django.utils.encoding import force_bytes
    from django.utils.http import urlsafe_base64_encode

    user = account()
    data = {
        "uid": urlsafe_base64_encode(force_bytes(user.pk)),
        "token": default_token_generator.make_token(user),
        "password": "Another-fixture-password-2026",
    }
    original_update = QuerySet.update

    def skip_racing_write(queryset, **fields):
        if queryset.model is get_user_model() and "password" in fields:
            return 0
        return original_update(queryset, **fields)

    monkeypatch.setattr(QuerySet, "update", skip_racing_write)
    assert send(client, "/api/account/reset/confirm", data).json()["error"] == "invalid_reset"
    user.refresh_from_db()
    assert user.check_password(PASSWORD)


def test_limiter_and_proxy():
    services.charge(("unit", 60, 2))
    services.charge(("unit", 60, 2))
    with pytest.raises(services.ApiError, match=None) as error:
        services.charge(("unit", 60, 2))
    assert error.value.code == "rate_limited"
    client = RequestFactory()
    assert views.ip(client.get("/", REMOTE_ADDR="", HTTP_X_REAL_IP="1.2.3.4")) == ""
    assert views.ip(client.get("/", HTTP_X_REAL_IP="1.2.3.4")) == "127.0.0.1"
    with override_settings(TRUSTED_PROXY="127.0.0.1"):
        assert views.ip(client.get("/", HTTP_X_REAL_IP="1.2.3.4")) == "1.2.3.4"
        assert views.ip(client.get("/", HTTP_X_REAL_IP="garbage")) == "127.0.0.1"
    with patch.object(services, "charge") as charge:
        from asgiref.sync import async_to_sync

        async_to_sync(services.allow_destination)(ipaddress.ip_address("8.8.8.8"), 7171)
        charge.assert_called_once_with(("destination:8.8.8.8:7171", 60, 1))


def test_submit_and_manage(client, monkeypatch):
    user = account()
    url = "/api/servers/submit"
    form = {"host": " Status.example.com ", "description": "Description", "pvp": "open"}
    assert send(client, url, form).status_code == 401
    client.force_login(user)
    for port in ("7171", 22, 65536, True):
        assert send(client, url, {**form, "port": port}).json()["error"] == "invalid_endpoint"
    assert send(client, url, {**form, "pvp": "other"}).json()["error"] == "invalid_input"
    assert send(client, url, {**form, "host": "bad"}).status_code == 422
    probe = AsyncMock(side_effect=[status.StatusError("unreachable"), RESULT])
    monkeypatch.setattr(views, "probe", probe)
    assert send(client, url, form).json()["error"] == "unreachable"
    assert not Server.objects.exists()
    published = send(client, url, {**form, "port": 24151})
    assert published.status_code == 201
    listing = published.json()
    assert listing["status"] == "online" and listing["players"] == 0 and listing["uptime"] == 100
    probe.assert_awaited_with("status.example.com", 24151, views.allow_destination)
    assert Sample.objects.get().players == 0
    assert send(client, url, {**form, "port": 24151}).status_code == 409
    assert client.get("/api/servers/mine").json()["items"] == [
        {**listing, "traffic": dict.fromkeys(views.TRAFFIC_FIELDS, 0)}
    ]
    manage = f"/api/servers/{listing['id']}/manage"
    assert send(client, manage, {"description": " New "}, "patch").json()["description"] == "New"
    other = get_user_model().objects.create_user(email="other@example.com")
    client.force_login(other)
    assert send(client, manage, {}, "delete").status_code == 404
    client.force_login(user)
    assert send(client, manage, {}, "delete").json() == {"ok": True}
    assert not Sample.objects.exists()
    assert client.get(f"/api/servers/{listing['id']}").status_code == 404


def test_rich_description_round_trip_and_legacy_edits(client, monkeypatch):
    owner = account()
    client.force_login(owner)
    submit = "/api/servers/submit"
    probe = AsyncMock(return_value=RESULT)
    monkeypatch.setattr(views, "probe", probe)
    blocked = {"type": "doc", "content": [{"type": "heading", "attrs": {"level": 1}}]}
    assert send(client, submit, {"host": "atlas.example", "descriptionDocument": blocked}).json() == {
        "error": "invalid_description"
    }
    assert client.post(submit, "[" * 2000, content_type="application/json").json() == {
        "error": "invalid_input"
    }
    probe.assert_not_awaited()
    document = {
        "type": "doc",
        "content": [
            {"type": "heading", "attrs": {"level": 2}, "content": [{"type": "text", "text": "Server rules"}]},
            {
                "type": "paragraph",
                "content": [{"type": "text", "text": "<em>Read carefully</em>", "marks": [{"type": "bold"}]}],
            },
        ],
    }
    response = send(client, submit, {"host": "atlas.example", "descriptionDocument": document})
    assert response.status_code == 201
    listing = response.json()
    endpoint = f"/api/servers/{listing['id']}"
    assert listing["descriptionDocument"] == document
    assert listing["description"] == "Server rules\n<em>Read carefully</em>"
    assert client.get(endpoint).json()["descriptionDocument"] == document
    assert client.get("/api/servers/mine").json()["items"][0]["descriptionDocument"] == document
    assert "descriptionDocument" not in client.get("/api/servers").json()["items"][0]
    assert send(client, endpoint + "/manage", {"descriptionDocument": blocked}, "patch").status_code == 400
    assert client.get(endpoint).json()["descriptionDocument"] == document
    assert send(client, endpoint + "/manage", {"description": "Legacy update"}, "patch").status_code == 200
    assert client.get(endpoint).json()["description"] == "Legacy update"
    assert client.get(endpoint).json()["descriptionDocument"] is None


def test_traffic_batches_are_bounded_csrf_checked_and_visible_only_to_owners(monkeypatch):
    owner = account()
    world = add(owner, "tracked.example")
    hidden = add(owner, "hidden.example")
    Server.objects.filter(pk=hidden.pk).update(hidden=True)
    client = Client(enforce_csrf_checks=True)
    endpoint = "/api/servers/traffic"
    event = {"impressions": [world.pk, world.pk, hidden.pk, 9999]}
    assert send(client, endpoint, event).status_code == 403
    token = client.get("/api/session").json()["csrf"]

    def report(value):
        return send(client, endpoint, value, HTTP_X_CSRFTOKEN=token)

    invalid = [
        {},
        {"other": [world.pk]},
        {"impressions": "1"},
        {"impressions": []},
        {"impressions": [1] * 51},
        {"impressions": [True]},
        {"impressions": [0]},
        {"impressions": [2**63]},
    ]
    for value in invalid:
        assert report(value).status_code == 400
    assert report(event).status_code == 204
    assert (
        report(
            {"listingClicks": [world.pk], "discordClicks": [world.pk], "websiteClicks": [world.pk]}
        ).status_code
        == 204
    )
    assert report({"discordClicks": [world.pk]}).status_code == 204
    hidden.refresh_from_db()
    assert hidden.directory_impressions == 0
    assert "traffic" not in client.get("/api/servers").json()["items"][0]
    assert "traffic" not in client.get(f"/api/servers/{world.pk}").json()
    assert client.get("/api/servers/mine").status_code == 401
    client.force_login(get_user_model().objects.create_user(email="another@example.com"))
    assert client.get("/api/servers/mine").json()["items"] == []
    client.force_login(owner)
    (listing,) = client.get("/api/servers/mine").json()["items"]
    assert listing["traffic"] == {
        "impressions": 1,
        "listingClicks": 1,
        "discordClicks": 2,
        "websiteClicks": 1,
    }

    def limited(*_):
        raise services.ApiError("rate_limited", 429)

    monkeypatch.setattr(views, "charge", limited)
    assert report(event).status_code == 429
    world.refresh_from_db()
    assert world.directory_impressions == 1


def test_publish_integrity(client, monkeypatch):
    user = account()
    add(user, "duplicate.example")
    with pytest.raises(services.ApiError) as exc:
        add(user, "duplicate.example")
    assert exc.value.code == "already_listed"
    monkeypatch.setattr(Server.objects, "create", lambda **kwargs: (_ for _ in ()).throw(IntegrityError()))
    with pytest.raises(IntegrityError):
        add(user, "other.example")


def test_existing_listing_metadata_is_checked_before_display(client):
    row = add(account(), "status.example")
    Server.objects.filter(pk=row.pk).update(
        name="  \u202e  ",
        engine="  Example\u200b   engine  ",
        client="Preview channel",
        experience="double XP",
        website="http://127.0.0.1",
    )
    directory = client.get("/api/servers").json()
    assert directory["clients"] == []
    (listing,) = directory["items"]
    assert listing["name"] == "status.example"
    assert listing["engine"] == "Example engine"
    assert listing["client"] == listing["experience"] == listing["website"] == ""
    detail = client.get(f"/api/servers/{row.pk}").json()
    assert detail["website"] == ""


def test_sort_and_history(client):
    user = account()
    instant = now()
    fresh = add(user, "atlas.example")
    offline = add(user, "offline.example", instant - timedelta(minutes=10))
    services.record(offline.id, None, instant - timedelta(minutes=1))
    stale = add(user, "stale.example", instant - timedelta(hours=2))
    add(user, "hidden.example")
    Server.objects.filter(host="hidden.example").update(hidden=True)
    base = "/api/servers"
    page = client.get(base).json()
    assert page["summary"]["online"] == 1 and page["summary"]["servers"] == 3
    assert page["countries"] == ["PL"] and page["clients"] == ["15.25"]
    assert [item["id"] for item in page["items"]] == [fresh.id, offline.id, stale.id]
    for state, expected in [("online", fresh), ("offline", offline), ("stale", stale)]:
        assert client.get(base, {"status": state}).json()["items"][0]["id"] == expected.id
    query = {
        "q": "ATLAS.EXAMPLE",
        "pvp": "open",
        "country": "PL",
        "client": "15.25",
        "sort": "uptime",
        "page": "999",
    }
    assert client.get(base, query).json()["page"] == 1
    assert len(client.get(base, query).json()["items"]) == 1
    Server.objects.bulk_create(
        [
            Server(
                submitted_by=user,
                name=f"Extra {number}",
                slug=f"extra-{number}",
                host=f"{number}.example",
                port=7171,
                created_at=instant,
                total_checks=1,
                last_checked=instant,
                next_check=instant,
            )
            for number in range(55)
        ]
    )
    assert client.get(base, {"sort": "newest", "page": "2"}).json()["page"] == 2
    assert client.get(f"{base}/{fresh.id}").json()["name"] == "Atlas"
    history = f"{base}/{fresh.id}/history"
    assert client.get(history, {"range": "year"}).status_code == 400
    assert client.get(f"{base}/99991/history").status_code == 404
    bucket = instant.replace(second=0, microsecond=0) - timedelta(minutes=instant.minute % 5, hours=1)
    for seconds, players in [(0, 0), (1, 4), (2, 3), (3, None), (300, None)]:
        Sample.objects.create(server=fresh, at=bucket + timedelta(seconds=seconds), players=players)
    for period, interval in [("24h", 300), ("7d", 3600), ("30d", 3600)]:
        data = client.get(history, {"range": period}).json()
        assert data["interval"] == interval
        assert {None, 4} <= {point["players"] for point in data["points"]}
    stats = client.get("/api/statistics").json()
    assert stats["country"][0]["country"] == "PL" and stats["engine"][0]["engine"] == "Canary 3.0"


def test_directory_sorts_visible_columns_before_pagination(client, monkeypatch):
    monkeypatch.setattr(views, "PAGE_SIZE", 2)
    user = account()
    hit = add(user, "atlas.example")
    second = add(user, "second.example")
    missing = add(user, "missing.example", now() - timedelta(hours=2))
    Server.objects.filter(pk=hit.pk).update(
        name="zeta",
        players=13,
        client="15.2",
        country="PL",
        pvp="optional",
        experience="10x",
        successful_checks=3,
        total_checks=4,
    )
    Server.objects.filter(pk=second.pk).update(
        name="Alpha",
        players=7,
        client="15.10",
        country="BR",
        pvp="enforced",
        experience="x2.5",
        successful_checks=2,
        total_checks=4,
    )
    Server.objects.filter(pk=missing.pk).update(
        name="beta",
        client="",
        country="",
        pvp="",
        experience="",
        successful_checks=0,
        total_checks=1,
    )

    def ordered(sort, direction=None):
        query = {"sort": sort}
        if direction:
            query["direction"] = direction
        return [
            item["id"]
            for number in (1, 2)
            for item in client.get("/api/servers", {**query, "page": number}).json()["items"]
        ]

    a, b, c = hit.pk, second.pk, missing.pk
    assert ordered("name", "asc") == [b, c, a]
    assert ordered("name", "desc") == [a, c, b]
    assert ordered("unknown", "invalid") == [a, b, c]
    assert ordered("players", "asc") == [b, a, c]
    assert ordered("status") == [a, b, c]
    assert ordered("status", "desc") == [c, a, b]
    assert ordered("uptime") == [a, b, c]
    assert ordered("uptime", "asc") == [c, b, a]
    assert ordered("client") == [a, b, c]
    assert ordered("client", "desc") == [b, a, c]
    assert ordered("country") == [b, a, c]
    assert ordered("pvp", "desc") == [a, b, c]
    assert ordered("exp") == [a, b, c]
    assert ordered("exp", "asc") == [b, a, c]


def test_country_sort_uses_localized_names_across_pages(client, monkeypatch):
    monkeypatch.setattr(views, "PAGE_SIZE", 2)
    user = account()
    url = "/api/servers"
    assert client.get(url, {"sort": "country"}).json()["items"] == []
    for code in ("GB", "PL", "SE", "US", "?!", ""):
        row = add(user, f"fixture-{Server.objects.count()}.example")
        Server.objects.filter(pk=row.pk).update(country=code)

    def codes(lang, direction="asc"):
        return [
            entry["country"]
            for page in (1, 2, 3)
            for entry in client.get(
                url, {"sort": "country", "direction": direction, "lang": lang, "page": page}
            ).json()["items"]
        ]

    assert codes("en") == ["PL", "SE", "GB", "US", "?!", ""]
    assert codes("pl") == ["PL", "US", "SE", "GB", "?!", ""]
    assert codes("pl", "desc") == ["GB", "SE", "US", "PL", "?!", ""]
    assert codes("unsupported") == codes("en")


def test_charts_use_the_latest_public_check_in_each_interval(client, monkeypatch):
    owner = account()
    instant = now().replace(minute=17, second=0, microsecond=0)
    hour = instant.replace(minute=0)
    monkeypatch.setattr(views, "now", lambda: instant)
    rows = {
        name: add(owner, f"{name}.example", hour - timedelta(days=8))
        for name in (
            "first",
            "second",
            "hidden",
            "blocked",
        )
    }
    Server.objects.filter(pk=rows["hidden"].pk).update(hidden=True)
    Server.objects.filter(pk=rows["blocked"].pk).update(blocked=True)
    for name, minute, players in [
        ("first", 1, 900),
        ("first", 4, 25),
        ("second", 3, 0),
        ("first", 6, None),
        ("hidden", 4, 500),
        ("blocked", 4, 800),
        ("second", 18, 900),
    ]:
        Sample.objects.create(server=rows[name], at=hour + timedelta(minutes=minute), players=players)

    url = "/api/charts"
    assert client.get(url, {"range": "year"}).json() == {"error": "invalid_range"}
    daily = client.get(url).json()["points"]
    assert len(daily) == 289
    assert [(point["players"], point["online"]) for point in daily[-4:]] == [
        (25, 2),
        (0, 0),
        (None, None),
        (None, None),
    ]
    weekly = client.get(url, {"range": "7d"}).json()["points"]
    assert len(weekly) == 169
    assert weekly[-1] == {"at": int(hour.timestamp() * 1000), "players": 0, "online": 1, "checked": 2}
    monthly = client.get(url, {"range": "30d"}).json()["points"]
    assert len(monthly) == 721
    assert monthly[-193]["online"] == 2


def test_chart_movers_compare_two_sampled_windows_and_rank_signed_changes(client, monkeypatch):
    owner = account()
    end = now().replace(minute=0, second=0, microsecond=0)
    monkeypatch.setattr(views, "now", lambda: end)
    start = end - timedelta(days=1)
    rows = {
        label: add(owner, f"{label}.example", end - timedelta(days=8))
        for label in ("gain", "small-gain", "loss", "steady", "short", "hidden", "blocked")
    }
    for label, row in rows.items():
        row.name, row.hidden, row.blocked = label, label == "hidden", label == "blocked"
        row.save(update_fields=["name", "hidden", "blocked"])
    for label, before, after, count in [
        ("gain", 5, 40, 6),
        ("small-gain", 12, 20, 6),
        ("loss", 35, 7, 6),
        ("steady", 10, 10, 6),
        ("short", 0, 999, 5),
        ("hidden", 0, 500, 6),
        ("blocked", 999, 0, 6),
    ]:
        for index in range(count):
            offset = timedelta(minutes=5 * index + 1)
            Sample.objects.create(server=rows[label], at=start + offset, players=before + index)
            Sample.objects.create(
                server=rows[label], at=end - timedelta(hours=1) + offset, players=after + index
            )
    Sample.objects.create(server=rows["gain"], at=end, players=None)
    Sample.objects.create(server=rows["short"], at=end, players=None)
    for index in range(6):
        Sample.objects.create(
            server=rows["gain"], at=start + timedelta(hours=1, minutes=index * 5 + 1), players=999
        )
        Sample.objects.create(
            server=rows["gain"], at=start + timedelta(hours=2, minutes=index * 5 + 1), players=40
        )
    result = client.get("/api/charts", {"range": "24h"}).json()
    assert [(change["name"], change["change"]) for change in result["gains"]] == [
        ("gain", 35),
        ("small-gain", 8),
    ]
    assert result["losses"] == [
        {"server_id": rows["loss"].pk, "name": "loss", "listing": "loss", "change": -28}
    ]
    assert result["drops"][0] == {
        "server_id": rows["gain"].pk,
        "name": "gain",
        "listing": "gain",
        "change": -0.96,
    }
    assert client.get("/api/charts", {"range": "7d"}).json()["gains"] == []


def test_daily_movers_compare_completed_hours_with_a_sufficient_baseline(client, monkeypatch):
    owner = account()
    end = now().replace(minute=0, second=0, microsecond=0)
    monkeypatch.setattr(views, "now", lambda: end + timedelta(minutes=30))
    start = end - timedelta(days=2)
    rows = {}
    for label, before, after, prior_hours, latest_hours in [
        ("gain", 20, 30, 12, 14),
        ("loss", 80, 60, 14, 12),
        ("steady", 10, 10, 12, 12),
        ("zero", 0, 10, 12, 12),
        ("short-before", 20, 40, 11, 12),
        ("short-after", 20, 40, 12, 11),
    ]:
        row = rows[label] = add(owner, f"{label}.example", start - timedelta(hours=1))
        for offset, count, players in [(0, prior_hours, before), (24, latest_hours, after)]:
            Sample.objects.bulk_create(
                Sample(server=row, at=start + timedelta(hours=offset + index, minutes=3), players=players)
                for index in range(count)
            )
    Sample.objects.create(server=rows["short-after"], at=end - timedelta(hours=1), players=None)
    Sample.objects.create(server=rows["short-after"], at=end + timedelta(minutes=5), players=999)
    Sample.objects.create(server=rows["gain"], at=end, players=999)
    assert client.get("/api/charts/movers").json() == {
        "comparable": 3,
        "gains": [
            {
                "server_id": rows["gain"].pk,
                "name": "Atlas",
                "listing": f"atlas--{rows['gain'].pk}",
                "change": 0.5,
            }
        ],
        "losses": [
            {
                "server_id": rows["loss"].pk,
                "name": "Atlas",
                "listing": f"atlas--{rows['loss'].pk}",
                "change": -0.25,
            }
        ],
    }

    Server.objects.filter(pk__in=[row.pk for row in rows.values()]).update(
        last_checked=end + timedelta(minutes=30)
    )
    items = client.get("/api/servers").json()["items"]
    assert {item["host"]: item["dailyPlayerChange"] for item in items} == {
        "gain.example": 0.5,
        "loss.example": -0.25,
        "steady.example": 0,
        "zero.example": None,
        "short-before.example": None,
        "short-after.example": None,
    }
    Server.objects.filter(pk=rows["gain"].pk).update(online=False)
    offline = client.get("/api/servers", {"q": "gain.example"}).json()["items"][0]
    assert offline["players"] is None and offline["dailyPlayerChange"] is None


def test_chart_popularity_weights_categories_by_fresh_players(client, monkeypatch):
    owner = account()
    stamp = now()
    monkeypatch.setattr(views, "now", lambda: stamp)
    url = "/api/charts/popularity"
    assert client.get(url).json() == {"total": 0, "client": [], "pvp": [], "worlds": [], "otherPlayers": 0}
    for idx, (version, pvp, players) in enumerate(
        [
            ("15.25", "open", 100),
            ("15.25", "optional", 15),
            ("7.40", "optional", 80),
            ("10.98", "open", 40),
            ("13.10", "retro", 30),
            ("8.60", "fun", 20),
            ("12.00", "open", 10),
            ("9.10", "open", 5),
            ("", "unsupported", 3),
            ("", "", 7),
        ]
    ):
        row = add(owner, f"protocol-{idx}.example", stamp)
        Server.objects.filter(pk=row.pk).update(client=version, pvp=pvp, players=players)
    for index, flags in enumerate(
        [{"online": False}, {"hidden": True}, {"blocked": True}, {"last_checked": stamp - timedelta(days=1)}]
    ):
        row = add(owner, f"excluded-{index}.example", stamp)
        Server.objects.filter(pk=row.pk).update(client="ignored", players=100, **flags)

    result = client.get(url).json()
    assert result["total"] == 310
    assert all(row["listing"] == f"atlas--{row['id']}" for row in result["worlds"])
    assert [(group["name"], group["players"]) for group in result["client"]] == [
        ("15.25", 115),
        ("7.40", 80),
        ("10.98", 40),
        ("13.10", 30),
        ("8.60", 20),
        ("", 10),
        (None, 15),
    ]
    assert [(group["name"], group["players"]) for group in result["pvp"]] == [
        ("open", 155),
        ("optional", 95),
        ("", 30),
        ("retro", 30),
    ]

    retired = Server.objects.get(client="8.60")
    Sample.objects.filter(server=retired).update(pvp="fun", players=20)
    assert client.get(f"/api/servers/{retired.id}").json()["pvp"] == ""
    assert client.get("/api/servers", {"pvp": "fun"}).json()["items"] == []
    history = client.get("/api/charts").json()["pvpHistory"]
    assert "value:fun" not in history["series"]
    assert history["points"][-1]["players"]["unreported"] == 20
    client.force_login(owner)
    response = send(client, f"/api/servers/{retired.id}/manage", {"pvp": "fun"}, method="patch")
    assert response.status_code == 400


def test_worker_loss_recovery_and_pruning(transactional_db, monkeypatch):
    user = account()
    instant = now()
    old = add(user, "old.example", instant - timedelta(days=31))
    errored = add(user, "errored.example", instant - timedelta(minutes=6))
    limited = add(user, "limited.example", instant - timedelta(minutes=6))
    healthy = add(user, "healthy.example", instant - timedelta(minutes=6))
    RateWindow.objects.create(key="expired", expires_at=instant - timedelta(seconds=1))
    calls = {
        "old.example": StatusErrorForTest(),
        "limited.example": services.ApiError("rate_limited"),
        "healthy.example": RESULT,
        "errored.example": RuntimeError("transient test error"),
    }

    async def fake_probe(host, port, guard):
        result = calls[host]
        if isinstance(result, Exception):
            raise result
        return result

    monkeypatch.setattr(services, "probe", fake_probe)
    call_command("poll_servers", "--once")
    for server in (old, limited, healthy, errored):
        server.refresh_from_db()
    assert old.online is False
    assert healthy.online and healthy.total_checks == 2
    assert limited.total_checks == 1 and limited.next_check > instant
    assert errored.total_checks == 1 and errored.next_check > instant
    assert not RateWindow.objects.filter(key="expired").exists()
    assert old.sample_set.get().players is None
    services.record(old.id, RESULT, instant + timedelta(seconds=1))
    assert old.sample_set.filter(players=0).exists()
    services.record(old.id, None, instant)
    services.record(99991, None, now())
    assert old.sample_set.count() == 2


def StatusErrorForTest():
    return status.StatusError("unreachable")


def test_worker_idle_and_busy_loops(monkeypatch, transactional_db):
    import asyncio

    from directory.management.commands import poll_servers

    first = add(account(), "old.example", now() - timedelta(days=31))
    Sample.objects.create(server=first, at=now() - timedelta(days=32), players=1)
    monkeypatch.setattr(poll_servers, "PRUNE_BATCH_SIZE", 1)
    monkeypatch.setattr(poll_servers, "poll_due", AsyncMock(side_effect=[0, 1, 0, KeyboardInterrupt]))

    async def check():
        with pytest.raises(KeyboardInterrupt):
            await poll_servers.Command().run(False)

    wait = AsyncMock()
    monkeypatch.setattr(poll_servers.asyncio, "sleep", wait)
    asyncio.run(check())
    assert [entry.args for entry in wait.await_args_list] == [(1,), (0.1,), (1,)]
    assert not Sample.objects.exists()


def test_shell_health_missing_and_admin(client, monkeypatch):
    with TemporaryDirectory(dir=Path.cwd()) as tmp_path:
        Path(tmp_path, "index.html").write_text("<body>OTS List</body>", encoding="utf8")
        with override_settings(WHITENOISE_ROOT=str(tmp_path), DEBUG=False):
            response = client.get("/")
            assert "OTS List" in response.content.decode()
            assert "script-src 'self'" in response["Content-Security-Policy"]
            assert "object-src 'none'" in response["Content-Security-Policy"]
            assert client.get("/unrecognized").json()["error"] == "not_found"
    assert client.get("/healthz").status_code == 200
    monkeypatch.setattr(views.connection, "cursor", lambda: (_ for _ in ()).throw(DatabaseError()))
    assert views.health(RequestFactory().get("/healthz")).status_code == 503
    server_admin = site._registry[Server]
    assert not server_admin.has_add_permission(None) and not server_admin.has_delete_permission(None)


def test_brand_reloads_from_the_same_asset(client):
    with TemporaryDirectory(dir=Path.cwd()) as directory:
        asset = Path(directory, "brand.svg")
        empty_root = Path(directory, "static")
        empty_root.mkdir()
        with override_settings(WHITENOISE_ROOT=empty_root, BRAND_FILE=asset):
            for shape in ("circle", "rect"):
                svg = f"<svg><{shape}/></svg>".encode()
                asset.write_bytes(svg)
                response = client.get("/brand.svg")
                assert response["Content-Type"] == "image/svg+xml"
                assert response["Cache-Control"] == "no-store"
                assert response.content == svg


def test_admin_login_is_rate_limited(client):
    assert client.get("/admin/login/").status_code == 200
    for _ in range(10):
        assert client.post("/admin/login/", {"username": "x", "password": "y"}).status_code == 200
    assert client.post("/admin/login/", {"username": "x", "password": "y"}).status_code == 429


def test_production_settings_validation(monkeypatch):
    from otslist import settings

    with monkeypatch.context() as scoped:
        scoped.setenv("OTS_PRODUCTION", "1")
        scoped.setenv("OTS_SECRET_KEY", "bad")
        with pytest.raises(RuntimeError, match="OTS_SECRET_KEY"):
            importlib.reload(settings)
    with monkeypatch.context() as scoped:
        scoped.setenv("OTS_PRODUCTION", "1")
        scoped.setenv("OTS_SECRET_KEY", "x" * 50)
        for url in ("", "http://ots.example", "https://ots.example/path"):
            scoped.setenv("OTS_PUBLIC_URL", url)
            with pytest.raises(RuntimeError, match="OTS_PUBLIC_URL"):
                importlib.reload(settings)
        scoped.setenv("OTS_PUBLIC_URL", "https://ots.example")
        assert importlib.reload(settings).SESSION_COOKIE_SECURE
    importlib.reload(settings)
    from otslist.wsgi import application

    assert callable(application)
