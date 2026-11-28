"""Synthetic directory data for the separate demo database."""

from dataclasses import asdict, dataclass
from datetime import timedelta
from math import sin, tau

from django.conf import settings
from django.contrib.auth.models import Permission
from django.db import transaction

from .descriptions import validate_document
from .discord import seed_community
from .models import Account, Sample, Server
from .status import Status


@dataclass(frozen=True)
class World:
    name: str
    host: str
    country: str
    pvp: str
    client: str
    players: int
    maximum: int
    experience: str
    description: tuple[str, str]

    def status(self, stamp):
        if self.players == 0:
            return None
        return self.snapshot(active_players(self.players, stamp))

    def snapshot(self, players):
        return Status(
            self.name,
            self.country,
            self.client,
            "Canary 3.0" if self.client == "15.25" else "The Forgotten Server",
            settings.PUBLIC_URL,
            self.experience,
            players,
            self.maximum,
            min(self.maximum, self.players * 2),
        )

    def listing_description(self):
        heading, paragraph = self.description
        document = {
            "type": "doc",
            "content": [
                {"type": "heading", "attrs": {"level": 2}, "content": [{"type": "text", "text": heading}]},
                {"type": "paragraph", "content": [{"type": "text", "text": paragraph}]},
            ],
        }
        return {"description": validate_document(document), "description_document": document}


WORLDS = (
    World(
        "Valewatch",
        "valewatch.example",
        "PL",
        "open",
        "15.25",
        362,
        1200,
        "3x",
        (
            "The roads through Valewatch",
            "Hunt along the river road, take contracts from the watchtowers, and gather a guild before crossing into contested ruins.",
        ),
    ),
    World(
        "Ashen Coast",
        "ashen-coast.example",
        "BR",
        "hardcore",
        "8.60",
        291,
        1000,
        "25x",
        (
            "The black-sand coast",
            "Volcanic caves and shipwrecks offer quick hunts between fights. Guilds contest the smuggler routes around the harbour and the passes into the caldera.",
        ),
    ),
    World(
        "Amberhold",
        "amberhold.example",
        "DE",
        "optional",
        "15.25",
        248,
        800,
        "5x",
        (
            "Beneath the amber keep",
            "Parties descend through the keep’s sealed vaults for boss encounters, then swap their finds in the market square.",
        ),
    ),
    World(
        "Westhaven",
        "westhaven.example",
        "US",
        "open",
        "10.98",
        179,
        700,
        "10x",
        (
            "West of the harbour walls",
            "Ferries connect the town to short island hunts. Crews who venture inland find longer quest routes and a contested bridge through the hills.",
        ),
    ),
    World(
        "Frostmere",
        "frostmere.example",
        "SE",
        "retro",
        "7.40",
        121,
        420,
        "2x",
        (
            "Across the frozen lake",
            "Slow progression gives you time to learn the ice caves. Bring supplies from town before heading across the lake to the remote hunting grounds.",
        ),
    ),
    World(
        "Ironvale",
        "ironvale.example",
        "PL",
        "retro",
        "8.60",
        98,
        450,
        "7x",
        (
            "Down the mine shafts",
            "An old mining town anchors a network of tunnels, dwarven outposts, and deep caverns. Take the lift down for longer hunts with a party.",
        ),
    ),
    World(
        "Cinderbrook",
        "cinderbrook.example",
        "GB",
        "optional",
        "15.25",
        76,
        350,
        "4x",
        (
            "Around the mill village",
            "Start with errands near the mill and follow the brook to woodland quests. Later hunts lead into the ruins south of the village.",
        ),
    ),
    World(
        "Wildbranch",
        "wildbranch.example",
        "BR",
        "",
        "8.60",
        54,
        250,
        "50x",
        (
            "Beyond the canopy",
            "Fast experience rates make it easy to try different vocations before tackling the jungle temples and their hidden side paths.",
        ),
    ),
    World(
        "North Lantern",
        "north-lantern.example",
        "CA",
        "open",
        "10.98",
        38,
        180,
        "3x",
        (
            "The lighthouse trail",
            "Follow lantern posts between northern camps. The trails lead to coastal caves, a cliffside fortress, and longer hunts far from the supply depot.",
        ),
    ),
    World(
        "Old Harbour",
        "old-harbour.example",
        "GB",
        "retro",
        "7.40",
        27,
        125,
        "2x",
        (
            "Life on the old docks",
            "An old-school port with low-rate progression, dockside trades, and hunting grounds reached by small boats or winding footpaths.",
        ),
    ),
    World(
        "Silver Fen",
        "silver-fen.example",
        "PL",
        "optional",
        "15.25",
        0,
        320,
        "5x",
        (
            "Footbridges through the fen",
            "Explore marsh paths and flooded crypts with a party. Raised boardwalks connect the villages and provide shortcuts back from longer hunts.",
        ),
    ),
    World(
        "Dawn Ridge",
        "dawn-ridge.example",
        "US",
        "open",
        "8.60",
        0,
        500,
        "10x",
        (
            "Over the eastern ridge",
            "Switchback trails lead from the foothill town to mountain camps. The highest pass gives rival guilds a reason to bring friends along.",
        ),
    ),
)
BY_HOST = {world.host: world for world in WORLDS}
DEMO_ADMIN_EMAIL = "admin@ots-list.example"


def active_players(base, stamp):
    minute = stamp.timestamp() / 60
    daily = sin(tau * minute / 1440 - 3)
    short = sin(minute * 0.12 + base)
    momentum = sin(tau * minute / (1440 * 3.5) + base * 0.23)
    return round(base * (1 + 0.28 * daily + 0.06 * short + 0.38 * momentum))


def seed_demo_admin():
    password = settings.DEMO_ADMIN_PASSWORD
    if not password:
        Account.objects.filter(email=DEMO_ADMIN_EMAIL).update(is_staff=False, is_superuser=False)
        return
    admin, _ = Account.objects.get_or_create(email=DEMO_ADMIN_EMAIL)
    if not admin.check_password(password):
        admin.set_password(password)
    admin.is_staff = True
    admin.is_superuser = False
    admin.save(update_fields=["password", "is_staff", "is_superuser"])
    admin.user_permissions.set(
        Permission.objects.filter(
            content_type__app_label="directory", codename__in=["view_server", "change_server"]
        )
    )


@transaction.atomic
def seed_demo(stamp):
    seed_demo_admin()
    demo_worlds = Server.objects.filter(host__in=BY_HOST, port=7171)
    demo_worlds.update(website=settings.PUBLIC_URL)
    Sample.objects.filter(server__in=demo_worlds, pvp="fun").update(pvp="")
    demo_worlds.filter(pvp="fun").update(pvp="")
    owner, _ = Account.objects.get_or_create(email="samples@ots-list.example")
    for index, world in enumerate(WORLDS):
        status = world.status(stamp)
        snapshot = asdict(status or world.snapshot(0))
        description = world.listing_description()
        row, created = Server.objects.get_or_create(
            host=world.host,
            port=7171,
            defaults={
                **snapshot,
                **description,
                "submitted_by": owner,
                "pvp": world.pvp,
                "total_checks": 1000,
                "successful_checks": 998 - (index * 7) % 40,
                "last_checked": stamp,
                "next_check": stamp + timedelta(minutes=5),
                "online": status is not None,
            },
        )
        seed_community(row, stamp, index)
        if not created:
            Server.objects.filter(pk=row.pk).update(**description)
            Sample.objects.filter(
                server=row, players__isnull=False, client__isnull=True, pvp__isnull=True
            ).update(client=world.client, pvp=world.pvp)
            # Refresh the curves for the existing fictional worlds as well as new ones.
            base = world.players or 74
            samples = list(
                Sample.objects.filter(server=row, players__isnull=False).only("id", "at", "players")
            )
            for sample in samples:
                sample.players = active_players(base, sample.at)
            Sample.objects.bulk_update(samples, ["players"])
            if row.online:
                Server.objects.filter(pk=row.pk).update(players=active_players(base, row.last_checked))
            continue
        step_minutes = list(range(0, 1440, 5)) + list(range(1440, 43200, 60))
        base = world.players or 74
        Sample.objects.bulk_create(
            [
                Sample(
                    server=row,
                    at=at,
                    players=active_players(base, at) if connected else None,
                    client=world.client if connected else None,
                    pvp=world.pvp if connected else None,
                )
                for step in step_minutes
                for at in (stamp - timedelta(minutes=step),)
                for connected in (
                    not ((step < 90 and status is None) or (step // 5 + index) % 127 in (45, 46)),
                )
            ]
        )
