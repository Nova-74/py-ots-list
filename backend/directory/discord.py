import http.client
import json
import re
from datetime import timedelta
from math import ceil, isfinite, sin, tau
from urllib.parse import urlsplit

from django.conf import settings
from django.db import transaction
from django.db.models import Exists, OuterRef, Sum
from django.utils.timezone import now

from .models import DiscordGuild, DiscordInvite, DiscordSample, Server

FRESHNESS = timedelta(hours=24)
REFRESH = timedelta(hours=1)


def invite_code(value):
    if not value:
        return ""
    url = urlsplit(value)
    prefixes = {"discord.gg": "/", "discord.com": "/invite/"}
    prefix = prefixes.get(url.netloc.lower())
    if url.scheme != "https" or not prefix or not url.path.startswith(prefix):
        raise ValueError("invalid_discord")
    code = url.path[len(prefix) :].removesuffix("/")
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", code):
        raise ValueError("invalid_discord")
    return code


def guild_invite(code):
    if not code:
        return None
    return DiscordInvite.objects.get_or_create(code=code, defaults={"next_check": now()})[0]


def invite_url(invite):
    if invite.code.startswith("demo-") and settings.DEMO:
        return "https://discord.com/"
    return f"https://discord.gg/{invite.code}"


def invite_data(invite, stamp, owner=False):
    if not invite or (not owner and invite.status != "verified"):
        return None
    guild = invite.guild
    fresh = guild and guild.counted_at and guild.counted_at >= stamp - FRESHNESS
    return {
        "status": invite.status,
        "url": invite_url(invite),
        "members": guild.members if fresh else None,
        "online": guild.online if fresh else None,
        "checkedAt": guild.counted_at if guild else None,
    }


def count(value):
    return value if type(value) is int and 0 <= value <= 2**53 - 1 else None


def retry_delay(value):
    try:
        delay = float(value)
        return max(1, ceil(delay)) if isfinite(delay) else 60
    except (ValueError, TypeError):
        return 60


def check_invite(code):
    # Accept a code from our validated database field, never an owner-supplied host or redirect.
    conn = http.client.HTTPSConnection("discord.com", timeout=5)
    try:
        conn.request(
            "GET", f"/api/v10/invites/{code}?with_counts=true", headers={"User-Agent": "OTS-List/1.0"}
        )
        response = conn.getresponse()
        if response.status == 404:
            return "expired", None
        if response.status == 429:
            delay = response.getheader("Retry-After")
            if delay is None:
                delay = json.loads(response.read(32769)).get("retry_after")
            return "limited", retry_delay(delay)
        if response.status != 200:
            return "retry", None
        body = response.read(32769)
        if len(body) > 32768:
            return "retry", None
        data = json.loads(body)
        guild = data.get("guild")
        if data.get("type") != 0 or not isinstance(guild, dict):
            return "expired", None
        guild_id = guild.get("id")
        if not isinstance(guild_id, str) or not re.fullmatch(r"[0-9]{1,24}", guild_id):
            return "retry", None
        return "verified", (
            guild_id,
            str(guild.get("name", ""))[:120],
            count(data.get("approximate_member_count")),
            count(data.get("approximate_presence_count")),
        )
    except (OSError, http.client.HTTPException, ValueError, AttributeError):
        return "retry", None
    finally:
        conn.close()


def public_invites():
    listings = Server.objects.filter(hidden=False, blocked=False, discord_invite=OuterRef("pk"))
    return DiscordInvite.objects.filter(Exists(listings))


def public_guilds():
    return DiscordGuild.objects.filter(pk__in=public_invites().filter(status="verified").values("guild_id"))


def public_summary(stamp):
    listings = Server.objects.filter(hidden=False, blocked=False, discord_invite__status="verified")
    guilds = public_guilds()
    return {
        "listings": listings.count(),
        "communities": guilds.count(),
        "memberships": guilds.filter(counted_at__gte=stamp - FRESHNESS).aggregate(total=Sum("members"))[
            "total"
        ],
    }


@transaction.atomic
def record_guild(stamp, guild_id, name, members, online):
    guild, _ = DiscordGuild.objects.get_or_create(pk=guild_id, defaults={"name": name})
    if members is not None or online is not None:
        guild.name, guild.members, guild.online, guild.counted_at = name, members, online, stamp
        guild.save(update_fields=["name", "members", "online", "counted_at"])
        DiscordSample.objects.update_or_create(
            guild=guild,
            at=stamp.replace(minute=0, second=0, microsecond=0),
            defaults={"members": members, "online": online},
        )
    return guild


def demo_counts(stamp, index):
    moment = stamp.timestamp() / 3600
    base = 1300 // (index + 1)
    members = base + round(18 * sin(moment / 37 + index))
    return members, round(members * (0.33 + 0.09 * sin(tau * moment / 24 + index)))


def seed_community(server, stamp, index):
    key = str(index // 2)
    code = "demo-" + key
    invite, created = DiscordInvite.objects.get_or_create(code=code)
    if created:
        name = server.name + " Community"
        guild = record_guild(stamp, code, name, *demo_counts(stamp, int(key)))
        invite.guild, invite.status, invite.next_check = guild, "verified", stamp + REFRESH
        invite.save(update_fields=["guild", "status", "next_check"])
        hour = stamp.replace(minute=0, second=0, microsecond=0)
        DiscordSample.objects.bulk_create(
            [
                DiscordSample(guild=guild, at=at, members=counts[0], online=counts[1])
                for offset in range(1, 720)
                for at in [hour - timedelta(hours=offset)]
                for counts in [demo_counts(at, int(key))]
            ]
        )
    Server.objects.filter(pk=server.pk, discord_invite__isnull=True).update(discord_invite=invite)


def refresh_one(invite, stamp):
    if settings.DEMO:
        result, payload = (
            "verified",
            (invite.guild_id, invite.guild.name, *demo_counts(stamp, int(invite.code[5:]))),
        )
    else:
        result, payload = check_invite(invite.code)
    if result == "limited":
        DiscordInvite.objects.filter(next_check__lt=stamp + timedelta(seconds=payload)).update(
            next_check=stamp + timedelta(seconds=payload)
        )
        return
    updates = {"next_check": stamp + REFRESH}
    if result == "verified":
        updates.update(status=result, guild=record_guild(stamp, *payload))
    if result == "expired":
        updates.update(status=result, next_check=None)
    DiscordInvite.objects.filter(pk=invite.pk).update(**updates)
