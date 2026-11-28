import importlib
from datetime import timedelta
from unittest.mock import AsyncMock

import pytest
from asgiref.sync import async_to_sync
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings
from django.utils.timezone import now

from directory import services
from directory.demo import DEMO_ADMIN_EMAIL, WORLDS, seed_demo_admin
from directory.descriptions import validate_document
from directory.models import Account, Sample, Server


@pytest.mark.django_db(transaction=True)
def test_demo_seeds_and_updates_without_network(client, monkeypatch):
    with pytest.raises(CommandError, match="OTS_DEMO"):
        call_command("seed_demo")
    assert not Server.objects.exists()
    assert not Account.objects.filter(email=DEMO_ADMIN_EMAIL).exists()
    assert client.get("/api/session").json()["demo"] is False

    with override_settings(DEMO=True, PUBLIC_URL="https://ots.example"):
        call_command("seed_demo")
        assert Server.objects.count() == len(WORLDS)
        assert Server.objects.filter(online=False).count() == 2
        assert set(Server.objects.values_list("website", flat=True)) == {"https://ots.example"}
        count = Sample.objects.count()
        assert count > 10_000
        wildbranch = Server.objects.get(host="wildbranch.example")
        assert wildbranch.pvp == ""
        Server.objects.filter(pk=wildbranch.pk).update(
            pvp="fun", website="", description="", description_document=None
        )
        Sample.objects.filter(server=wildbranch, players__isnull=False).update(pvp="fun")
        call_command("seed_demo")
        wildbranch.refresh_from_db()
        assert wildbranch.pvp == ""
        assert not Sample.objects.filter(server=wildbranch, pvp="fun").exists()
        assert Sample.objects.count() == count
        demo_items = client.get("/api/servers").json()["items"]
        assert len(demo_items) == len(WORLDS)
        assert all(item["website"] == "https://ots.example" for item in demo_items)
        assert all(item["discord"]["url"] == "https://ots.example" for item in demo_items)
        assert len({item["description"] for item in demo_items}) == len(WORLDS)
        for item in demo_items:
            detail = client.get(f"/api/servers/by-listing/{item['listing']}").json()
            assert detail["descriptionDocument"]["content"][0]["attrs"] == {"level": 2}
            assert validate_document(detail["descriptionDocument"]) == item["description"]
        listing = client.get("/api/servers", {"country": "PL"}).json()
        assert {row["name"] for row in listing["items"]} == {"Valewatch", "Ironvale", "Silver Fen"}
        row = Server.objects.get(host="valewatch.example")
        response = client.get(f"/api/servers/{row.pk}/history", {"range": "30d"}).json()
        assert len({point["players"] for point in response["points"]}) > 50

        receiver = Account.objects.create_user("demo-user@example.com")
        client.force_login(receiver)
        assert client.get("/api/session").json()["demo"] is True
        owned = client.get("/api/servers/mine").json()["items"]
        assert len(owned) == len(WORLDS)
        assert all(item["traffic"]["impressions"] > item["traffic"]["listingClicks"] > 0 for item in owned)
        assert client.delete(f"/api/servers/{row.pk}/manage").json() == {"error": "demo_read_only"}
        assert (
            client.post(
                "/api/servers/traffic", {"impressions": [row.pk]}, content_type="application/json"
            ).status_code
            == 204
        )
        row.refresh_from_db()
        assert row.directory_impressions == 0
        probe = AsyncMock()
        monkeypatch.setattr(services, "probe", probe)
        response = client.post(
            "/api/servers/submit", {"host": "elsewhere.example"}, content_type="application/json"
        )
        assert response.status_code == 403 and response.json()["error"] == "demo_read_only"
        previous = row.last_checked
        async_to_sync(services.poll_one)(row)
        row.refresh_from_db()
        assert row.last_checked > previous and row.players > 0
        assert row.website == "https://ots.example"
        row.host = "missing.example"
        row.last_checked = now() - timedelta(minutes=1)
        row.save()
        async_to_sync(services.poll_one)(row)
        row.refresh_from_db()
        assert row.online is False
        probe.assert_not_awaited()


@pytest.mark.django_db
def test_demo_admin_can_moderate_only_while_enabled(client):
    password = "isolated-demo-fixture-password"
    with override_settings(DEMO=True, DEMO_ADMIN_PASSWORD=password):
        seed_demo_admin()
        admin = Account.objects.get(email=DEMO_ADMIN_EMAIL)
        assert admin.is_staff and not admin.is_superuser
        assert admin.get_all_permissions() == {"directory.view_server", "directory.change_server"}
        response = client.post(
            "/admin/login/", {"username": DEMO_ADMIN_EMAIL, "password": password, "next": "/admin/"}
        )
        assert response.status_code == 302
        assert client.get("/admin/directory/server/").status_code == 200
        seed_demo_admin()
        admin.refresh_from_db()
        assert admin.check_password(password)

    with override_settings(DEMO=True, DEMO_ADMIN_PASSWORD=""):
        seed_demo_admin()
        admin.refresh_from_db()
        assert not admin.is_staff
        assert client.get("/admin/directory/server/").status_code == 302


def test_demo_uses_a_separate_database_file(monkeypatch):
    from otslist import settings

    with monkeypatch.context() as env:
        env.delenv("OTS_DB", raising=False)
        env.setenv("OTS_DEMO", "0")
        live = importlib.reload(settings).DATABASES["default"]["NAME"]
        env.setenv("OTS_DEMO", "1")
        env.setenv("OTS_DB", str(live))
        demo = importlib.reload(settings).DATABASES["default"]["NAME"]
        assert live.parent == demo.parent and live != demo
        assert live.name == "otslist.sqlite3" and demo.name == "demo.sqlite3"
    importlib.reload(settings)
