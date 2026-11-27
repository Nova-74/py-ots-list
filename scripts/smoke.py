"""Verify the production image in an isolated Compose project."""
import json
import os
import subprocess
from pathlib import Path
from uuid import uuid4
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
PROJECT = f"ots-smoke-{uuid4().hex[:10]}"
PORT = os.environ.get("OTS_SMOKE_PORT", "18080")
ENV = {**os.environ, "OTS_PORT": PORT, "OTS_ENV_FILE": "docker/smoke.env", "OTS_DEMO": "0"}
COMPOSE = ["docker", "compose", "--env-file", "docker/smoke.env", "--project-name", PROJECT]


def compose(*args, capture=False):
    return subprocess.run(
        [*COMPOSE, *args], cwd=ROOT, env=ENV, check=True, text=True,
        stdout=subprocess.PIPE if capture else None,
    ).stdout


def get(path):
    with urlopen(f"http://127.0.0.1:{PORT}{path}", timeout=4) as response:
        return response.read()


def checks():
    assert len(compose("ps", "-q", capture=True).splitlines()) == 1
    assert json.loads(get("/healthz")) == {"ok": True}
    assert b"OTS List" in get("/")
    assert b"<svg" in get("/brand.svg")
    assert b"OTS List" in get("/charts")


def main():
    try:
        compose("up", "--build", "--detach", "--wait")
        checks()
        assert not json.loads(get("/api/servers"))["items"]
        assert not json.loads(get("/api/charts/discord"))["communities"]
        compose(
            "exec", "-T", "ots-list", "python", "manage.py", "shell", "--command",
            "from django.utils.timezone import now; from directory.models import Account; "
            "from directory.services import publish; from directory.status import Status; "
            "a=Account.objects.create_user('smoke@example.com'); "
            "publish(a,'fixture.test',7171,'','open',Status('Docker Fixture','PL','15.25','Canary','','',9,100,9),now())",
        )
        compose("restart")
        compose("up", "--detach", "--wait", "--no-build")
        checks()
        row, = json.loads(get("/api/servers"))["items"]
        assert row["name"] == "Docker Fixture" and row["players"] == 9
        assert row["website"] == "" and row["discord"] is None
        assert row["listing"] == "docker-fixture"
        assert b"OTS List" in get("/servers/docker-fixture")
        assert json.loads(get("/api/servers/by-listing/docker-fixture"))["id"] == row["id"]
        assert 9 in {point["players"] for point in json.loads(get(f"/api/servers/{row['id']}/history"))["points"]}
        ENV["OTS_DEMO"] = "1"
        compose("up", "--detach", "--wait", "--no-build")
        checks()
        assert json.loads(get("/api/session"))["demo"]
        demo = json.loads(get("/api/servers"))["items"]
        assert len(demo) == 12 and all(entry["name"] != "Docker Fixture" for entry in demo)
        assert all(entry["website"] == f"http://localhost:{PORT}" for entry in demo)
        assert all(
            entry["discord"]["members"] > 0 and entry["discord"]["url"] == "https://discord.com/"
            for entry in demo
        )
        discord = json.loads(get("/api/statistics"))["discord"]
        assert discord["listings"] == 12 and discord["communities"] == 6
        assert json.loads(get("/api/charts?range=7d"))["clientHistory"]["series"]
        assert len(json.loads(get("/api/charts/discord?range=7d"))["points"]) == 169

        ENV["OTS_DEMO"] = "0"
        compose("up", "--detach", "--wait", "--no-build")
        assert not json.loads(get("/api/session"))["demo"]
        assert [entry["name"] for entry in json.loads(get("/api/servers"))["items"]] == ["Docker Fixture"]
        print("Single-container startup, persistence and demo isolation passed.")
    except Exception:
        compose("logs", "--no-color")
        raise
    finally:
        compose("down", "--volumes", "--rmi", "local")


if __name__ == "__main__":
    main()
