from dataclasses import asdict
from datetime import UTC, datetime, timedelta
from hashlib import sha256

from asgiref.sync import sync_to_async
from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils.timezone import now

from .demo import BY_HOST
from .discord import invite_data
from .models import RateWindow, Sample, Server, public_pvp
from .status import StatusError, client_version, display_text, experience_rate, probe, website_url

POLL_INTERVAL = timedelta(minutes=5)
STALE_AFTER = timedelta(minutes=15)
RETENTION = timedelta(days=30)


class ApiError(ValueError):
    def __init__(self, code, status=400):
        self.code = code
        self.status = status


@transaction.atomic
def charge(*limits):
    seconds = int(now().timestamp())
    for key, window, maximum in limits:
        expires = datetime.fromtimestamp((seconds // window + 1) * window, UTC)
        entry, created = RateWindow.objects.get_or_create(
            key=sha256(key.encode()).hexdigest(), expires_at=expires
        )
        if not created:
            if entry.count >= maximum:
                raise ApiError("rate_limited", 429)
            entry.count += 1
            entry.save(update_fields=["count"])


@sync_to_async
def allow_destination(address, port):
    charge((f"destination:{address}:{port}", 60, 1))


def state(server, current_time):
    if server.last_checked < current_time - STALE_AFTER:
        return "stale"
    return "online" if server.online else "offline"


def serialize(server, current_time, owner=False, include_document=False):
    status = state(server, current_time)
    data = {
        "id": server.pk,
        "name": display_text(server.name, 120) or server.host[:120],
        "listing": server.listing,
        "host": server.host,
        "port": server.port,
        "country": server.country,
        "pvp": public_pvp(server.pvp),
        "client": client_version(server.client),
        "engine": display_text(server.engine, 80),
        "website": server.website if settings.DEMO else website_url(server.website),
        "description": server.description,
        "experience": experience_rate(server.experience),
        "players": server.players if status == "online" else None,
        "maximum": server.maximum,
        "peak": server.peak,
        "status": status,
        "uptime": round(100 * server.successful_checks / server.total_checks, 2),
        "checkedAt": server.last_checked,
        "createdAt": server.created_at,
        "discord": invite_data(server.discord_invite, current_time, owner),
    }
    if owner or include_document:
        data["descriptionDocument"] = server.description_document
    return data


@transaction.atomic
def publish(
    account,
    host,
    port,
    description,
    pvp,
    result,
    checked_at,
    discord_invite=None,
    *,
    description_document=None,
):
    try:
        with transaction.atomic():
            server = Server.objects.create(
                submitted_by=account,
                host=host,
                port=port,
                description=description,
                description_document=description_document,
                pvp=pvp,
                discord_invite=discord_invite,
                **asdict(result),
                online=True,
                total_checks=1,
                successful_checks=1,
                last_checked=checked_at,
                next_check=checked_at + POLL_INTERVAL,
            )
    except IntegrityError as error:
        if Server.objects.filter(host=host, port=port).exists():
            raise ApiError("already_listed", 409) from error
        raise
    Sample.objects.create(server=server, at=checked_at, players=result.players, client=result.client, pvp=pvp)
    return server


@transaction.atomic
def record(server_id, result, checked_at):
    server = Server.objects.filter(pk=server_id, hidden=False, blocked=False).first()
    if server is None or server.last_checked >= checked_at:
        return
    server.last_checked = checked_at
    server.next_check = checked_at + POLL_INTERVAL
    server.online = result is not None
    server.total_checks += 1
    if result is not None:
        server.successful_checks += 1
        previous_peak = server.peak
        for attribute, value in asdict(result).items():
            setattr(server, attribute, value)
        server.peak = max(previous_peak, result.peak, result.players)
    server.save()
    Sample.objects.create(
        server=server,
        at=checked_at,
        players=result.players if result else None,
        client=result.client if result else None,
        pvp=public_pvp(server.pvp) if result else None,
    )


async def poll_one(server):
    if settings.DEMO:
        stamp = now()
        world = BY_HOST.get(server.host)
        await sync_to_async(record)(server.pk, world.status(stamp) if world else None, stamp)
        return

    try:
        result = await probe(server.host, server.port, allow_destination)
    except ApiError:
        await Server.objects.filter(pk=server.pk).aupdate(next_check=now() + timedelta(minutes=1))
        return
    except StatusError:
        result = None
    await sync_to_async(record)(server.pk, result, now())
