import re
from unicodedata import normalize

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models

PVP_TYPES = ("open", "optional", "hardcore", "retro")


def public_pvp(value):
    return value if value in PVP_TYPES else ""


def server_slug(name):
    plain = normalize("NFKD", name.lower().replace("ł", "l")).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", plain).strip("-")[:120].rstrip("-") or "server"
    return f"server-{slug}" if slug.isdecimal() else slug


class AccountManager(BaseUserManager):
    def create_user(self, email, password=None, **fields):
        if not email:
            raise ValueError("Email is required.")
        account = self.model(email=email.strip().lower(), **fields)
        account.set_password(password)
        account.save(using=self._db)
        return account

    def create_superuser(self, email, password=None, **fields):
        return self.create_user(email, password, is_staff=True, is_superuser=True, **fields)


class Account(AbstractUser):
    username = None
    email = models.EmailField(unique=True)
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []
    objects = AccountManager()


class DiscordGuild(models.Model):
    id = models.CharField(primary_key=True, max_length=24)
    name = models.CharField(max_length=120)
    members = models.PositiveBigIntegerField(null=True)
    online = models.PositiveBigIntegerField(null=True)
    counted_at = models.DateTimeField(null=True)


class DiscordInvite(models.Model):
    code = models.CharField(primary_key=True, max_length=100)
    guild = models.ForeignKey(DiscordGuild, null=True, on_delete=models.SET_NULL)
    status = models.CharField(max_length=10, default="pending")
    next_check = models.DateTimeField(null=True, db_index=True)


class DiscordSample(models.Model):
    guild = models.ForeignKey(DiscordGuild, on_delete=models.CASCADE)
    at = models.DateTimeField(db_index=True)
    members = models.PositiveBigIntegerField(null=True)
    online = models.PositiveBigIntegerField(null=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["guild", "at"], name="unique_discord_hour")]


class Server(models.Model):
    discord_invite = models.ForeignKey(DiscordInvite, null=True, blank=True, on_delete=models.SET_NULL)
    submitted_by = models.ForeignKey(Account, on_delete=models.PROTECT)
    host = models.CharField(max_length=253)
    port = models.PositiveIntegerField()
    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=127, editable=False)
    country = models.CharField(max_length=2, blank=True, db_index=True)
    pvp = models.CharField(max_length=12, blank=True, db_index=True)
    client = models.CharField(max_length=32, blank=True, db_index=True)
    engine = models.CharField(max_length=80, blank=True)
    website = models.URLField(blank=True)
    description = models.TextField(blank=True)
    description_document = models.JSONField(null=True, blank=True, editable=False)
    experience = models.CharField(max_length=32, blank=True)
    players = models.PositiveBigIntegerField(default=0, db_index=True)
    maximum = models.PositiveBigIntegerField(default=0)
    peak = models.PositiveBigIntegerField(default=0)
    total_checks = models.PositiveIntegerField(default=0)
    successful_checks = models.PositiveIntegerField(default=0)
    last_checked = models.DateTimeField()
    online = models.BooleanField(default=False)
    next_check = models.DateTimeField(db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    hidden = models.BooleanField(default=False, db_index=True)
    blocked = models.BooleanField(default=False)
    directory_impressions = models.PositiveBigIntegerField(default=0)
    directory_clicks = models.PositiveBigIntegerField(default=0)
    discord_clicks = models.PositiveBigIntegerField(default=0)
    website_clicks = models.PositiveBigIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["host", "port"], name="unique_status_endpoint")]

    def save(self, *args, **kwargs):
        self.slug = server_slug(self.name)
        fields = kwargs.get("update_fields") or ()
        if "name" in fields:
            kwargs["update_fields"] = {*fields, "slug"}
        super().save(*args, **kwargs)


class Sample(models.Model):
    server = models.ForeignKey(Server, on_delete=models.CASCADE)
    at = models.DateTimeField()
    players = models.PositiveBigIntegerField(null=True)
    client = models.CharField(max_length=32, null=True)
    pvp = models.CharField(max_length=12, null=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["server", "at"], name="unique_status_sample")]
        indexes = [models.Index(fields=["at"])]


class RateWindow(models.Model):
    key = models.CharField(max_length=64)
    expires_at = models.DateTimeField(db_index=True)
    count = models.PositiveIntegerField(default=1)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["key", "expires_at"], name="unique_rate_window")]
