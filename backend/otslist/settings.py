import os
from pathlib import Path
from urllib.parse import urlsplit

BASE_DIR = Path(__file__).resolve().parent.parent
SECRET_KEY = os.environ.get("OTS_SECRET_KEY", "ots-list-local-development-only")
PRODUCTION = os.environ.get("OTS_PRODUCTION") == "1"
if PRODUCTION and len(SECRET_KEY) < 50:
    raise RuntimeError("Set OTS_SECRET_KEY to at least 50 characters in production.")
DEBUG = not PRODUCTION
ALLOWED_HOSTS = os.environ.get("OTS_ALLOWED_HOSTS", "localhost,127.0.0.1,testserver").split(",")
CSRF_FAILURE_VIEW = "directory.views.csrf_failure"
TRUSTED_PROXY = os.environ.get("OTS_TRUSTED_PROXY", "")
CSRF_TRUSTED_ORIGINS = os.environ.get("OTS_TRUSTED_ORIGINS", "").split()
ROOT_URLCONF = "otslist.urls"
WSGI_APPLICATION = "otslist.wsgi.application"
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "directory",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]
DEMO = os.environ.get("OTS_DEMO") == "1"
DEMO_ADMIN_PASSWORD = os.environ.get(
    "OTS_DEMO_ADMIN_PASSWORD", "" if PRODUCTION else "OTS-List-Demo-Admin!2026"
)
DATA_DIR = Path(os.environ.get("OTS_DATA_DIR", BASE_DIR))
DATABASE_PATH = DATA_DIR / "demo.sqlite3" if DEMO else os.environ.get("OTS_DB", DATA_DIR / "otslist.sqlite3")
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": DATABASE_PATH,
        "OPTIONS": {
            "timeout": 10,
            "init_command": "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;",
            "transaction_mode": "IMMEDIATE",
        },
    }
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
AUTH_USER_MODEL = "directory.Account"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 12}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
]
PASSWORD_RESET_TIMEOUT = 3600
EMAIL_BACKEND = os.environ.get("OTS_EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend")
EMAIL_HOST = os.environ.get("OTS_SMTP_HOST", "localhost")
EMAIL_PORT = int(os.environ.get("OTS_SMTP_PORT", "587"))
EMAIL_HOST_USER = os.environ.get("OTS_SMTP_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("OTS_SMTP_PASSWORD", "")
EMAIL_USE_TLS = os.environ.get("OTS_SMTP_TLS", "1") == "1"
EMAIL_TIMEOUT = 5
DEFAULT_FROM_EMAIL = os.environ.get("OTS_FROM_EMAIL", "OTS List <noreply@localhost>")
LOCAL_PORT = os.environ.get("OTS_PORT", "8080")
PUBLIC_URL = os.environ.get("OTS_PUBLIC_URL", f"http://localhost:{LOCAL_PORT}").rstrip("/")
public_origin = urlsplit(PUBLIC_URL)
if PRODUCTION and (public_origin.scheme != "https" or not public_origin.netloc or public_origin.path):
    raise RuntimeError("Set OTS_PUBLIC_URL to the public HTTPS origin in production.")
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = PRODUCTION
SECURE_REDIRECT_EXEMPT = [r"^healthz$"]
SECURE_HSTS_SECONDS = 31536000 if PRODUCTION else 0
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = PRODUCTION
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = CSRF_COOKIE_SAMESITE = "Lax"
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
DATA_UPLOAD_MAX_MEMORY_SIZE = 16384
LANGUAGE_CODE = "en"
USE_TZ = True
TIME_ZONE = "UTC"
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
BRAND_FILE = Path(os.environ.get("OTS_BRAND_FILE", BASE_DIR.parent / "frontend" / "public" / "brand.svg"))
COUNTRIES_FILE = Path(
    os.environ.get("OTS_COUNTRIES_FILE", BASE_DIR.parent / "frontend" / "src" / "countries.json")
)
WHITENOISE_ROOT = os.environ.get("OTS_WEB_ROOT", str(BASE_DIR.parent / "frontend" / "dist"))
WHITENOISE_IMMUTABLE_FILE_TEST = r"/assets/[^/]+-[a-zA-Z0-9_-]{8,}\."
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}
