import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from django.core.management.utils import get_random_secret_key

BASE_DIR = Path(__file__).resolve().parent.parent
DEBUG = os.getenv("DJANGO_DEBUG", "1") == "1"
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY")
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured("Set DJANGO_SECRET_KEY outside local development.")
    SECRET_KEY = get_random_secret_key()

ALLOWED_HOSTS = os.getenv("GATEHOUSE_HOSTS", "localhost,127.0.0.1,[::1]").split(",")
CORS_ORIGINS = set(os.getenv(
    "GATEHOUSE_WEB_ORIGINS", "http://localhost:8081,http://127.0.0.1:8081"
).split(","))
INSTALLED_APPS = ["access"]
MIDDLEWARE = ["django.middleware.security.SecurityMiddleware", "gatehouse.middleware.DemoCors"]
ROOT_URLCONF = "gatehouse.urls"
DATA_UPLOAD_MAX_MEMORY_SIZE = 16 * 1024
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
USE_TZ = True

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.getenv("POSTGRES_DB", "gatehouse"),
        "USER": os.getenv("POSTGRES_USER", "gatehouse"),
        "PASSWORD": os.getenv("POSTGRES_PASSWORD", ""),
        "HOST": os.getenv("POSTGRES_HOST", "127.0.0.1"),
        "PORT": os.getenv("POSTGRES_PORT", "5432"),
    }
}
