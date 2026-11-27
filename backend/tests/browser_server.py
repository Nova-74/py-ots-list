import os
import sys
from pathlib import Path

backend = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(backend))
os.environ.update(
    DJANGO_SETTINGS_MODULE="otslist.settings",
    OTS_PRODUCTION="0",
    OTS_DEMO="0",
    OTS_PUBLIC_URL="http://127.0.0.1:8766",
    OTS_EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    OTS_DB=str(backend / ".browser-test.sqlite3"),
)

from django import setup  # noqa: E402

setup()

from django.core import mail  # noqa: E402
from django.core.management import call_command  # noqa: E402
from django.http import JsonResponse  # noqa: E402
from django.urls import path  # noqa: E402

from directory import views  # noqa: E402
from directory.status import Status, StatusError  # noqa: E402
from otslist.urls import urlpatterns  # noqa: E402


async def fixture_probe(host, port, guard):
    if host != "atlas.example":
        raise StatusError("unreachable")
    return Status("Atlas Test World", "PL", "15.25", "Canary 3.0", "https://atlas.example", "3", 27, 100, 43)


views.probe = fixture_probe
urlpatterns.append(
    path(
        "test-only/mail",
        lambda request: JsonResponse(
            {"link": next(line for line in mail.outbox[-1].body.splitlines() if line.startswith("http"))}
        ),
    )
)
Path(os.environ["OTS_DB"]).unlink(missing_ok=True)
call_command("migrate", verbosity=0)
call_command("runserver", "127.0.0.1:8766", "--noreload")
