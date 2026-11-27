from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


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


class Server(models.Model):
    submitted_by = models.ForeignKey(Account, on_delete=models.PROTECT)
    host = models.CharField(max_length=253)
    port = models.PositiveIntegerField()
    name = models.CharField(max_length=120)
    country = models.CharField(max_length=2, blank=True, db_index=True)
    pvp = models.CharField(max_length=12, blank=True, db_index=True)
    client = models.CharField(max_length=32, blank=True, db_index=True)
    engine = models.CharField(max_length=80, blank=True)
    website = models.URLField(blank=True)
    description = models.TextField(blank=True)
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

    class Meta:
        constraints = [models.UniqueConstraint(fields=["host", "port"], name="unique_status_endpoint")]


class Sample(models.Model):
    server = models.ForeignKey(Server, on_delete=models.CASCADE)
    at = models.DateTimeField()
    players = models.PositiveBigIntegerField(null=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["server", "at"], name="unique_status_sample")]
        indexes = [models.Index(fields=["at"])]


class RateWindow(models.Model):
    key = models.CharField(max_length=64)
    expires_at = models.DateTimeField(db_index=True)
    count = models.PositiveIntegerField(default=1)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["key", "expires_at"], name="unique_rate_window")]
