import ipaddress
import json
import logging
import re
from datetime import timedelta
from functools import wraps
from pathlib import Path

from asgiref.sync import async_to_sync
from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.forms import PasswordResetForm
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import DatabaseError, IntegrityError, connection, transaction
from django.db.models import (
    Case,
    CharField,
    Count,
    Exists,
    ExpressionWrapper,
    F,
    FloatField,
    IntegerField,
    Max,
    OuterRef,
    Q,
    Sum,
    Value,
    When,
)
from django.db.models.functions import Cast, Concat, Lower, NullIf, Replace, StrIndex, Substr, TruncHour
from django.http import HttpResponse, JsonResponse
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from django.utils.timezone import now
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_safe

from .analytics import RANGES, chart_data, daily_changes, daily_movers, latest_checks, span
from .demo import BY_HOST
from .descriptions import MAX_TEXT, InvalidDescription, check_text, validate_document
from .discord import FRESHNESS, guild_invite, invite_code, public_guilds, public_summary
from .models import PVP_TYPES, Account, DiscordSample, Sample, Server
from .services import STALE_AFTER, ApiError, allow_destination, charge, publish, serialize
from .status import StatusError, client_version, normalize_host, probe

logger = logging.getLogger(__name__)
PAGE_SIZE = 50
TRAFFIC_FIELDS = {
    "impressions": "directory_impressions",
    "listingClicks": "directory_clicks",
    "discordClicks": "discord_clicks",
    "websiteClicks": "website_clicks",
}
# The shared catalog lists the exact displayed names in each language's alphabetical order.
COUNTRY_RANKS = {
    locale: {code: index for index, code in enumerate(names)}
    for locale, names in json.loads(settings.COUNTRIES_FILE.read_text(encoding="utf8")).items()
}
SORT = {
    "name": ("asc", ("sort_name",)),
    "players": ("desc", ("active_players",)),
    "status": ("asc", ("sort_status",)),
    "uptime": ("desc", ("uptime_ratio",)),
    "client": ("asc", ("client_major", "client_minor", "sort_client")),
    "country": ("asc", ("sort_country",)),
    "pvp": ("asc", ("sort_pvp",)),
    "exp": ("desc", ("sort_exp",)),
    "discordMembers": ("desc", ("sort_discord",)),
    "newest": ("desc", ("created_at",)),
}


def api(*methods, account=False):
    def decorate(view):
        @wraps(view)
        def handler(request, *args, **kwargs):
            try:
                if request.method not in methods:
                    return JsonResponse(
                        {"error": "method"}, status=405, headers={"Allow": ", ".join(methods)}
                    )
                if account and not request.user.is_authenticated:
                    raise ApiError("sign_in_required", 401)
                return view(request, *args, **kwargs)
            except ApiError as error:
                return JsonResponse({"error": error.code}, status=error.status)

        return handler

    return decorate


def csrf_failure(request, reason=""):
    return JsonResponse({"error": "csrf"}, status=403)


def body(request):
    if request.content_type != "application/json":
        raise ApiError("invalid_input", 415)
    try:
        data = json.loads(request.body)
    except (ValueError, RecursionError) as error:
        raise ApiError("invalid_input") from error
    if not isinstance(data, dict):
        raise ApiError("invalid_input")
    return data


def string(data, key, limit, default=""):
    value = data.get(key, default)
    if not isinstance(value, str) or len(value) > limit:
        raise ApiError("invalid_input")
    return value


def credentials(data):
    email = string(data, "email", 254).strip().lower()
    password = string(data, "password", 128)
    try:
        validate_email(email)
    except ValidationError as error:
        raise ApiError("invalid_email") from error
    return email, password


def validate_new_password(password, account):
    try:
        validate_password(password, account)
    except ValidationError as error:
        raise ApiError("weak_password") from error


def ip(request):
    # The ingress must sanitize headers. Direct deployments deliberately use the socket peer.
    peer = request.META.get("REMOTE_ADDR", "")
    if peer and peer == settings.TRUSTED_PROXY:
        try:
            return str(ipaddress.ip_address(request.headers.get("X-Real-IP", "")))
        except ValueError:
            pass
    return peer


def session_response(request, email, status=200):
    return JsonResponse({"email": email, "csrf": get_token(request), "demo": settings.DEMO}, status=status)


@api("GET")
def session(request):
    email = request.user.email if request.user.is_authenticated else None
    return session_response(request, email)


@api("POST")
def sign_up(request):
    charge((f"signup:{ip(request)}", 3600, 10))
    email, password = credentials(body(request))
    validate_new_password(password, Account(email=email))
    try:
        with transaction.atomic():
            account = Account.objects.create_user(email=email, password=password)
    except IntegrityError as error:
        raise ApiError("account_exists", 409) from error
    login(request, account)
    return session_response(request, account.email, status=201)


@api("POST")
def sign_in(request):
    email, password = credentials(body(request))
    charge((f"login:{ip(request)}", 900, 30), (f"login:{ip(request)}:{email}", 900, 8))
    account = authenticate(request, email=email, password=password)
    if account is None:
        raise ApiError("invalid_credentials", 401)
    login(request, account)
    return session_response(request, account.email)


@api("POST")
def sign_out(request):
    logout(request)
    return session_response(request, None)


@api("POST")
def reset_request(request):
    data = body(request)
    email, _ = credentials({"email": string(data, "email", 254)})
    charge((f"reset:{ip(request)}", 3600, 10), (f"reset-account:{email}", 3600, 3))
    form = PasswordResetForm({"email": email})
    form.is_valid()
    language = request.headers.get("Accept-Language", "en")
    locale = "pl" if language.startswith("pl") else "en"
    try:
        form.save(
            domain_override=settings.PUBLIC_URL.split("://", 1)[1],
            use_https=settings.PUBLIC_URL.startswith("https://"),
            email_template_name=f"directory/reset_{locale}.txt",
            subject_template_name=f"directory/subject_{locale}.txt",
        )
    except OSError:
        logger.exception("Could not send password reset")
    return JsonResponse({"ok": True})


@api("POST")
def reset_confirm(request):
    charge((f"reset-confirm:{ip(request)}", 900, 20))
    data = body(request)
    try:
        account = Account.objects.get(pk=force_str(urlsafe_base64_decode(string(data, "uid", 32))))
    except (Account.DoesNotExist, ValueError, ValidationError, OverflowError) as error:
        raise ApiError("invalid_reset") from error
    if not default_token_generator.check_token(account, string(data, "token", 128)):
        raise ApiError("invalid_reset")
    password = string(data, "password", 128)
    validate_new_password(password, account)
    previous_password = account.password
    account.set_password(password)
    updated = Account.objects.filter(pk=account.pk, password=previous_password).update(
        password=account.password
    )
    if not updated:
        raise ApiError("invalid_reset")
    return JsonResponse({"ok": True})


def public_servers():
    return Server.objects.filter(hidden=False, blocked=False)


def with_listings(servers):
    duplicates = public_servers().filter(slug=OuterRef("slug")).exclude(pk=OuterRef("pk"))
    return servers.annotate(
        listing=Case(
            When(Exists(duplicates), then=Concat("slug", Value("--"), Cast("pk", CharField()))),
            default=F("slug"),
            output_field=CharField(),
        )
    )


def options(queryset, field):
    return list(queryset.exclude(**{field: ""}).order_by(field).values_list(field, flat=True).distinct())


def totals_for(queryset, online):
    totals = queryset.aggregate(
        servers=Count("id"),
        live_count=Count("id", filter=online),
        player_count=Sum("players", filter=online, default=0),
        checkedAt=Max("last_checked"),
    )
    return {
        "servers": totals["servers"],
        "online": totals["live_count"],
        "players": totals["player_count"],
        "checkedAt": totals["checkedAt"],
    }


def fresh(current_time):
    return Q(online=True, last_checked__gte=current_time - STALE_AFTER)


@api("GET")
def directory(request):
    current_time = now()
    base = public_servers()
    online = fresh(current_time)
    rows = base.select_related("discord_invite__guild").alias(
        sort_pvp=Case(When(pvp__in=PVP_TYPES, then=F("pvp"))),
    )
    cutoff = current_time - STALE_AFTER
    query = request.GET.get("q", "").strip()[:120]
    if query:
        rows = rows.filter(Q(name__icontains=query) | Q(host__icontains=query))
    for name, field in (("country", "country"), ("pvp", "sort_pvp"), ("client", "client")):
        value = request.GET.get(name, "")[:32]
        if value:
            rows = rows.filter(**{field: value})
    status = request.GET.get("status")
    if status == "online":
        rows = rows.filter(online)
    if status == "offline":
        rows = rows.filter(online=False, last_checked__gte=cutoff)
    if status == "stale":
        rows = rows.filter(last_checked__lt=cutoff)
    pages = max(1, (rows.count() + PAGE_SIZE - 1) // PAGE_SIZE)
    page_input = request.GET.get("page", "")
    page = min(pages, max(1, int(page_input))) if re.fullmatch(r"[0-9]{1,8}", page_input) else 1
    start = (page - 1) * PAGE_SIZE
    sort = request.GET.get("sort")
    default_direction, fields = SORT.get(sort, SORT["players"])
    countries = options(base, "country")
    if sort == "country":
        ranks = COUNTRY_RANKS.get(request.GET.get("lang"), COUNTRY_RANKS["en"])
        rows = rows.alias(
            sort_country=Case(
                *(
                    When(country=code, then=Value(ranks[code.upper()]))
                    for code in countries
                    if code.upper() in ranks
                ),
                output_field=IntegerField(),
            )
        )
    direction = request.GET.get("direction")
    if direction not in ("asc", "desc"):
        direction = default_direction
    saved_version = NullIf("client", Value(""))
    client_separator = StrIndex("client", Value("."))
    rows = rows.alias(
        sort_name=Lower("name"),
        active_players=Case(When(online, then=F("players"))),
        sort_status=Case(
            When(online, then=Value(0)), When(last_checked__lt=cutoff, then=Value(2)), default=Value(1)
        ),
        uptime_ratio=ExpressionWrapper(F("successful_checks") * 1.0 / F("total_checks"), FloatField()),
        client_major=Cast(saved_version, IntegerField()),
        client_minor=Case(
            When(client__contains=".", then=Cast(Substr("client", client_separator + 1), IntegerField())),
            default=Value(0),
        ),
        sort_client=saved_version,
        sort_discord=Case(
            When(
                discord_invite__status="verified",
                discord_invite__guild__counted_at__gte=current_time - FRESHNESS,
                then=F("discord_invite__guild__members"),
            ),
        ),
        sort_exp=Cast(NullIf(Replace(Lower("experience"), Value("x"), Value("")), Value("")), FloatField()),
    )
    order = [getattr(F(field), direction)(nulls_last=True) for field in fields]
    summary = totals_for(base, online)
    items = [
        serialize(row, current_time)
        for row in with_listings(rows).order_by(*order, "id")[start : start + PAGE_SIZE]
    ]
    live_ids = [item["id"] for item in items if item["players"] is not None]
    changes = {row["server_id"]: row["change"] for row in daily_changes(current_time, live_ids)}
    for item in items:
        item["dailyPlayerChange"] = changes.get(item["id"])
    return JsonResponse(
        {
            "items": items,
            "page": page,
            "pages": pages,
            "summary": summary,
            "countries": countries,
            "clients": [value for value in options(base, "client") if client_version(value)],
        }
    )


@api("GET")
def detail(request, listing):
    listing = str(listing)
    rows = with_listings(public_servers()).select_related("discord_invite__guild")
    server = rows.filter(slug=listing).first()
    if server is None:
        suffix = re.search(r"(?:^|-)([0-9]{1,19})$", listing)
        server = rows.filter(pk=suffix[1]).first() if suffix else None
    elif server.listing != listing:
        raise ApiError("not_found", 404)
    if server is None:
        raise ApiError("not_found", 404)
    return JsonResponse(serialize(server, now(), include_document=True))


@api("GET")
def history(request, server_id):
    get_object_or_404(public_servers(), pk=server_id)
    period = request.GET.get("range", "24h")
    if period not in RANGES:
        raise ApiError("invalid_range")
    current_time = now()
    start = current_time - timedelta(days=RANGES[period])
    samples = Sample.objects.filter(server_id=server_id, at__gte=start)
    interval = 300 if period == "24h" else 3600
    if period != "24h":
        samples = (
            samples.annotate(hour=TruncHour("at"))
            .values("hour")
            .annotate(peak_players=Max("players"))
            .order_by("hour")
            .values_list("hour", "peak_players")
        )
    else:
        samples = samples.order_by("at").values_list("at", "players")
    buckets = {}
    for stamp, players in samples:
        bucket = int(stamp.timestamp()) // interval * interval
        previous = buckets.get(bucket)
        if previous is None or (players is not None and players > previous):
            buckets[bucket] = players
    start_bucket = int(start.timestamp()) // interval * interval
    end_bucket = int(current_time.timestamp()) // interval * interval
    return JsonResponse(
        {
            "points": [
                {"at": stamp * 1000, "players": buckets.get(stamp)}
                for stamp in range(start_bucket, end_bucket + 1, interval)
            ],
            "interval": interval,
        }
    )


def chart_period(request):
    period = request.GET.get("range", "24h")
    if period not in RANGES:
        raise ApiError("invalid_range")
    return period


@api("GET")
def charts(request):
    data = chart_data(now(), chart_period(request))
    return JsonResponse(chart_listings(data, ("gains", "losses", "surges", "drops")))


def chart_listings(data, groups):
    items = [item for group in groups for item in data[group]]
    listings = dict(
        with_listings(public_servers())
        .filter(pk__in={item["server_id"] for item in items})
        .values_list("pk", "listing")
    )
    for item in items:
        item["listing"] = listings.get(item["server_id"], str(item["server_id"]))
    return data


@api("GET")
def chart_movers(request):
    return JsonResponse(chart_listings(daily_movers(now()), ("gains", "losses")))


@api("GET")
def chart_reliability(request):
    period = chart_period(request)
    start, _, _ = span(now(), period)
    rows = (
        Sample.objects.filter(at__range=(start, now()), server__in=public_servers())
        .values("server_id", name=F("server__name"))
        .annotate(attempts=Count("pk"), failures=Count("pk", filter=Q(players__isnull=True)))
        .filter(attempts__gte=12)
        .alias(failure_rate=ExpressionWrapper(1.0 * F("failures") / F("attempts"), FloatField()))
        .order_by("-failure_rate", "-attempts", "server_id")[:10]
    )
    return JsonResponse({"items": list(rows)})


@api("GET")
def chart_checks(request, server_id):
    get_object_or_404(public_servers(), pk=server_id)
    end = now()
    start, interval, stamps = span(end, chart_period(request))
    checks = {
        bucket: players is not None
        for _, _, bucket, players, _, _ in latest_checks(start, end, interval, [server_id])
    }
    return JsonResponse({"points": [{"at": stamp * 1000, "success": checks.get(stamp)} for stamp in stamps]})


@api("GET")
def chart_discord(request):
    period = chart_period(request)
    stamp = now()
    all_guilds = public_guilds()
    leaders = list(
        all_guilds.filter(counted_at__gte=stamp - FRESHNESS, members__isnull=False)
        .order_by("-members", "id")
        .values("id", "name", "members")[:5]
    )
    selected = request.GET.get("guild") or (leaders[0]["id"] if leaders else None)
    if not selected:
        return JsonResponse({"communities": leaders, "guild": None, "points": []})
    guild = get_object_or_404(all_guilds, pk=selected)
    start = stamp - timedelta(days=RANGES[period])
    hours = range(int(start.timestamp()) // 3600 * 3600, int(stamp.timestamp()) + 1, 3600)
    values = {
        int(at.timestamp()): (members, online)
        for at, members, online in DiscordSample.objects.filter(
            guild=guild, at__gte=start.replace(minute=0, second=0, microsecond=0)
        ).values_list("at", "members", "online")
    }
    points = []
    for hour in hours:
        members, online = values.get(hour, (None, None))
        points.append({"at": hour * 1000, "members": members, "online": online})
    return JsonResponse({"communities": leaders, "guild": guild.pk, "points": points})


@api("GET")
def chart_popularity(request):
    rows = public_servers().filter(fresh(now()), players__gt=0)
    pvp = Case(When(pvp__in=PVP_TYPES, then=F("pvp")), default=Value(""))

    def share_for(category):
        groups = (
            rows.values(category=category)
            .annotate(player_count=Sum("players"))
            .order_by("-player_count", "category")
            .values_list("category", "player_count")
        )
        return [{"name": name, "players": players} for name, players in groups]

    client_share = share_for(F("client"))
    known = [entry for entry in client_share if entry["name"]]
    client = known[:5] + [entry for entry in client_share if not entry["name"]]
    other = sum(entry["players"] for entry in known[5:])
    if other:
        client.append({"name": None, "players": other})
    total = sum(entry["players"] for entry in client_share)
    worlds = list(
        with_listings(rows).order_by("-players", "id").values("id", "name", "players", "listing")[:5]
    )
    return JsonResponse(
        {
            "total": total,
            "worlds": worlds,
            "otherPlayers": total - sum(world["players"] for world in worlds),
            "client": client,
            "pvp": share_for(pvp),
        }
    )


@api("GET")
def statistics(request):
    base = public_servers()
    online = fresh(now())
    totals = totals_for(base, online)
    groups = {}
    for field in ("country", "engine"):
        groups[field] = list(
            base.exclude(**{field: ""})
            .values(field)
            .annotate(
                servers=Count("id"),
                players=Sum("players", filter=online, default=0),
            )
            .order_by("-servers", field)[:20]
        )
    return JsonResponse({"summary": totals, "discord": public_summary(now()), **groups})


def listing_fields(data):
    document = data.get("descriptionDocument")
    try:
        description = (
            validate_document(document)
            if document is not None
            else check_text(string(data, "description", MAX_TEXT)).strip()
        )
    except InvalidDescription as error:
        raise ApiError(str(error)) from error
    pvp = string(data, "pvp", 12)
    if pvp and pvp not in PVP_TYPES:
        raise ApiError("invalid_input")
    return description, document, pvp


def listing_invite(data):
    try:
        return invite_code(string(data, "discordInvite", 240).strip())
    except ValueError as error:
        raise ApiError("invalid_discord") from error


@api("POST", account=True)
def submit(request):
    if settings.DEMO:
        raise ApiError("demo_read_only", 403)
    data = body(request)
    port = data.get("port", 7171)
    if type(port) is not int or not 1024 <= port <= 65535:
        raise ApiError("invalid_endpoint")
    description, document, pvp = listing_fields(data)
    code = listing_invite(data)
    try:
        host = normalize_host(string(data, "host", 253))
        if Server.objects.filter(host=host, port=port).exists():
            raise ApiError("already_listed", 409)
        charge(
            (f"submit-user:{request.user.pk}", 3600, 10),
            (f"submit-ip:{ip(request)}", 3600, 20),
            ("submissions", 60, 30),
        )
        result = async_to_sync(probe)(host, port, allow_destination)
    except StatusError as error:
        raise ApiError(str(error), 422) from error
    checked_at = now()
    server = publish(
        request.user,
        host,
        port,
        description,
        pvp,
        result,
        checked_at,
        guild_invite(code),
        description_document=document,
    )
    server = with_listings(Server.objects).select_related("discord_invite__guild").get(pk=server.pk)
    return JsonResponse(serialize(server, checked_at, include_document=True), status=201)


@api("POST")
def record_traffic(request):
    data = body(request)
    if not data or data.keys() - TRAFFIC_FIELDS.keys():
        raise ApiError("invalid_input")
    for ids in data.values():
        if not isinstance(ids, list) or not 1 <= len(ids) <= PAGE_SIZE:
            raise ApiError("invalid_input")
        if any(type(pk) is not int or not 1 <= pk < 2**63 for pk in ids):
            raise ApiError("invalid_input")
    if not settings.DEMO:
        with transaction.atomic():
            charge((f"traffic-ip:{ip(request)}", 60, 180), ("traffic", 60, 3000))
            for event, ids in data.items():
                field = TRAFFIC_FIELDS[event]
                public_servers().filter(pk__in=ids).update(**{field: F(field) + 1})
    return HttpResponse(status=204)


@api("GET", account=True)
def mine(request):
    scope = {"host__in": BY_HOST, "port": 7171} if settings.DEMO else {"submitted_by": request.user}
    listings = (
        with_listings(public_servers())
        .filter(**scope)
        .select_related("discord_invite__guild")
        .order_by("-created_at")
    )
    current_time = now()
    items = []
    for row in listings:
        if settings.DEMO:
            impressions = 340 + 97 * row.pk % 3600
            clicks = impressions * (5 + row.pk % 13) // 100
            traffic = {
                "impressions": impressions,
                "listingClicks": clicks,
                "discordClicks": clicks // 3,
                "websiteClicks": clicks // 2,
            }
        else:
            traffic = {event: getattr(row, field) for event, field in TRAFFIC_FIELDS.items()}
        items.append({**serialize(row, current_time, owner=True), "traffic": traffic})
    return JsonResponse({"items": items})


@api("PATCH", "DELETE", account=True)
def manage(request, server_id):
    if settings.DEMO:
        raise ApiError("demo_read_only", 403)
    user_listings = with_listings(public_servers()).filter(submitted_by=request.user)
    server = get_object_or_404(user_listings, pk=server_id)
    if request.method == "DELETE":
        user_listings.filter(pk=server.pk).delete()
        return JsonResponse({"ok": True})
    data = body(request)
    description, document, pvp = listing_fields(data)
    if "discordInvite" in data:
        server.discord_invite = guild_invite(listing_invite(data))
    server.description, server.description_document, server.pvp = description, document, pvp
    server.save(update_fields=["description", "description_document", "pvp", "discord_invite"])
    return JsonResponse(serialize(server, now(), owner=True))


@require_safe
def health(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except DatabaseError:
        return JsonResponse({"ok": False}, status=503)
    return JsonResponse({"ok": True})


@require_safe
def brand_asset(request):
    return HttpResponse(
        settings.BRAND_FILE.read_bytes(), content_type="image/svg+xml", headers={"Cache-Control": "no-store"}
    )


@require_safe
@ensure_csrf_cookie
def shell(request, **kwargs):
    return HttpResponse(
        Path(settings.WHITENOISE_ROOT, "index.html").read_text(encoding="utf-8"),
        headers={
            "Cache-Control": "no-cache",
            "Content-Security-Policy": (
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                "img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
            ),
        },
    )


def missing(request, exception):
    return JsonResponse({"error": "not_found"}, status=404)
