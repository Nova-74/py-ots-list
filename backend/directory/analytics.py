from collections import Counter
from datetime import timedelta
from itertools import groupby

from django.db import connection

from .models import public_pvp

RANGES = {"24h": 1, "7d": 7, "30d": 30}
HOUR = 3600


def span(end, period):
    start = end - timedelta(days=RANGES[period])
    interval = 300 if period == "24h" else 3600
    stamps = range(int(start.timestamp()) // interval * interval, int(end.timestamp()) + 1, interval)
    return start, interval, stamps


def latest_checks(start, end, interval, server_ids=None):
    bounds = [connection.ops.adapt_datetimefield_value(stamp) for stamp in (start, end)]
    params = [interval, interval, *bounds]
    server_filter = ""
    if server_ids is not None:
        if not server_ids:
            return
        placeholders = ", ".join(["%s"] * len(server_ids))
        server_filter = f"AND sample.server_id IN ({placeholders})"
        params.extend(server_ids)
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            WITH latest AS (
                SELECT unixepoch(sample.at) / %s * %s AS bucket, sample.server_id, MAX(sample.at) AS checked_at
                FROM directory_sample AS sample
                JOIN directory_server AS server ON server.id = sample.server_id
                WHERE sample.at BETWEEN %s AND %s AND NOT server.hidden AND NOT server.blocked
                  {server_filter}
                GROUP BY sample.server_id, bucket
            )
            SELECT latest.server_id, server.name, bucket, sample.players, sample.client, sample.pvp
            FROM latest
            JOIN directory_sample AS sample ON sample.server_id = latest.server_id AND sample.at = latest.checked_at
            JOIN directory_server AS server ON server.id = latest.server_id
            ORDER BY latest.server_id, bucket
            """,
            params,
        )
        yield from cursor


def movement(values, window, stamps):
    sums, counts = [0], [0]
    for value in values:
        sums.append(sums[-1] + (value or 0))
        counts.append(counts[-1] + (value is not None))

    def average(index):
        end = index + window
        count = counts[end] - counts[index]
        return (sums[end] - sums[index]) / count if count >= window // 2 else None

    averages = [average(index) for index in range(len(values) - window + 1)]
    first, last = averages[0], averages[-1]
    net = round(last - first) if first is not None and last is not None else None
    best, drop = None, 0.0
    for index, before in enumerate(averages[:-window]):
        after = averages[index + window]
        if before is None or after is None:
            continue
        if before > 0 and after < before:
            drop = min(drop, round(after / before - 1, 3))
        change = round(after - before)
        if change > 0 and (best is None or change > best["change"]):
            best = {
                "change": change,
                "before": round(before, 1),
                "after": round(after, 1),
                "at": stamps[index + window] * 1000,
            }
    return net, best, drop


def daily_changes(end, server_ids=None):
    end = end.replace(minute=0, second=0, microsecond=0)
    middle = end - timedelta(days=1)
    start = middle - timedelta(days=1)
    boundary = int(middle.timestamp())
    checks = latest_checks(start, end - timedelta(microseconds=1), HOUR, server_ids)
    for (server_id, name), rows in groupby(checks, key=lambda row: row[:2]):
        previous, latest = [], []
        for _, _, bucket, players, _, _ in rows:
            if players is not None:
                (previous if bucket < boundary else latest).append(players)
        if len(previous) < 12 or len(latest) < 12 or not sum(previous):
            continue
        change = round((sum(latest) / len(latest)) / (sum(previous) / len(previous)) - 1, 3)
        yield {"server_id": server_id, "name": name, "change": change}


def daily_movers(end):
    changes = list(daily_changes(end))
    gains = [row for row in changes if row["change"] > 0]
    losses = [row for row in changes if row["change"] < 0]
    return {
        "comparable": len(changes),
        "gains": sorted(gains, key=lambda row: (-row["change"], row["server_id"]))[:5],
        "losses": sorted(losses, key=lambda row: (row["change"], row["server_id"]))[:5],
    }


def share_history(stamps, bins, limit):
    weights = Counter()
    for bucket in bins.values():
        weights.update({key: value for key, value in bucket.items() if key is not None and key != ""})
    shown = [key for key, _ in sorted(weights.items(), key=lambda item: (-item[1], item[0]))[:limit]]
    allowed = set(shown)
    points = []
    categories = set()
    for stamp in stamps:
        bucket = bins.get(stamp, {})
        grouped = Counter()
        if any(key is not None for key in bucket):
            for key, value in bucket.items():
                category = (
                    f"value:{key}"
                    if key in allowed
                    else ("untracked" if key is None else "unreported" if key == "" else "other")
                )
                grouped[category] += value
        categories.update(grouped)
        points.append({"at": stamp * 1000, "players": dict(grouped)})
    order = [f"value:{key}" for key in shown] + ["other", "unreported", "untracked"]
    return {"series": [key for key in order if key in categories], "points": points}


def chart_data(end, period):
    start, interval, stamps = span(end, period)
    window = 12 if period == "24h" else 24
    totals = {}
    clients, pvps = {}, {}
    gains, losses, surges, drops = [], [], [], []
    comparable = 0
    for (server_id, name), rows in groupby(latest_checks(start, end, interval), key=lambda row: row[:2]):
        values = [None] * len(stamps)
        for _, _, bucket, players, client, pvp in rows:
            total = totals.setdefault(bucket, [0, 0, 0])
            total[2] += 1
            if players is not None:
                total[0] += players
                total[1] += 1
                values[(bucket - stamps.start) // interval] = players
                if players:
                    clients.setdefault(bucket, Counter())[client] += players
                    pvps.setdefault(bucket, Counter())[None if pvp is None else public_pvp(pvp)] += players
        change, surge, drop = movement(values[:-1], window, stamps)
        server = {"server_id": server_id, "name": name}
        if change is not None:
            comparable += 1
            if change:
                (gains if change > 0 else losses).append({**server, "change": change})
        if surge:
            surges.append({**server, **surge})
        if drop:
            drops.append({**server, "change": drop})
    return {
        "points": [
            dict(
                zip(
                    ("at", "players", "online", "checked"),
                    (stamp * 1000, *totals.get(stamp, (None, None, None))),
                    strict=True,
                )
            )
            for stamp in stamps
        ],
        "gains": sorted(gains, key=lambda row: (-row["change"], row["server_id"]))[:5],
        "losses": sorted(losses, key=lambda row: (row["change"], row["server_id"]))[:5],
        "surges": sorted(surges, key=lambda row: (-row["change"], row["server_id"]))[:5],
        "drops": sorted(drops, key=lambda row: (row["change"], row["server_id"]))[:5],
        "comparable": comparable,
        "clientHistory": share_history(stamps, clients, 5),
        "pvpHistory": share_history(stamps, pvps, 5),
    }
