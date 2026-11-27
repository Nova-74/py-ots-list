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
ENV = {**os.environ, "OTS_PORT": PORT, "OTS_ENV_FILE": "docker/smoke.env"}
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


def main():
    try:
        compose("up", "--build", "--detach", "--wait")
        checks()
        assert not json.loads(get("/api/servers"))["items"]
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
        assert 9 in {point["players"] for point in json.loads(get(f"/api/servers/{row['id']}/history"))["points"]}
        print("Single-container Docker startup, restart and persistence passed.")
    except Exception:
        compose("logs", "--no-color")
        raise
    finally:
        compose("down", "--volumes", "--rmi", "local")


if __name__ == "__main__":
    main()
