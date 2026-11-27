import asyncio
import logging
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import close_old_connections
from django.utils.timezone import now

from directory.models import RateWindow, Sample, Server
from directory.services import POLL_INTERVAL, RETENTION, poll_one

logger = logging.getLogger(__name__)
PRUNE_BATCH_SIZE = 10000


async def poll_due():
    due = [
        item
        async for item in Server.objects.filter(hidden=False, blocked=False, next_check__lte=now()).order_by(
            "next_check", "id"
        )[:32]
    ]
    outcomes = await asyncio.gather(*(poll_one(item) for item in due), return_exceptions=True)
    for server, outcome in zip(due, outcomes, strict=True):
        if isinstance(outcome, Exception):
            logger.error("Status worker error", exc_info=outcome)
            await Server.objects.filter(pk=server.pk, last_checked=server.last_checked).aupdate(
                next_check=now() + POLL_INTERVAL
            )
    return len(due)


class Command(BaseCommand):
    help = "Poll listed OTS status endpoints and prune expired data."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true")

    def handle(self, *args, **options):
        asyncio.run(self.run(options["once"]))

    async def run(self, once):
        from asgiref.sync import sync_to_async

        prune_at = now()
        while True:
            current_time = now()
            if current_time >= prune_at:
                expired = [
                    item
                    async for item in Sample.objects.filter(at__lt=current_time - RETENTION).values_list(
                        "pk", flat=True
                    )[:PRUNE_BATCH_SIZE]
                ]
                await Sample.objects.filter(pk__in=expired).adelete()
                await RateWindow.objects.filter(expires_at__lte=current_time).adelete()
                if len(expired) < PRUNE_BATCH_SIZE:
                    prune_at = current_time + timedelta(hours=1)
            scanned = await poll_due()
            await sync_to_async(close_old_connections)()
            if once:
                return
            await asyncio.sleep(0.1 if scanned else 1)
