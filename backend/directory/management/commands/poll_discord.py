import time
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import close_old_connections
from django.utils.timezone import now

from directory.discord import public_invites, refresh_one
from directory.models import DiscordSample


class Command(BaseCommand):
    help = "Refresh public Discord invites and cached member counts."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true")

    def handle(self, *args, **options):
        prune_at = now()
        while True:
            stamp = now()
            if stamp >= prune_at:
                DiscordSample.objects.filter(at__lt=stamp - timedelta(days=30)).delete()
                prune_at = stamp + timedelta(hours=1)
            invite = (
                public_invites()
                .filter(next_check__lte=stamp)
                .select_related("guild")
                .order_by("next_check", "code")
                .first()
            )
            if invite:
                refresh_one(invite, stamp)
            close_old_connections()
            if options["once"]:
                return
            time.sleep(1 if invite else 15)
