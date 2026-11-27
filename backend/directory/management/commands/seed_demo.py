from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils.timezone import now

from directory.demo import seed_demo


class Command(BaseCommand):
    help = "Populate the isolated demonstration database."

    def handle(self, *args, **options):
        if not settings.DEMO:
            raise CommandError("Enable OTS_DEMO before seeding demonstration data.")
        seed_demo(now())
