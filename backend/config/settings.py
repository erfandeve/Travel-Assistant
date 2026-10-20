"""Django settings. Every deploy-specific value is read from the environment."""

from datetime import timedelta

from .env import BASE_DIR, env_bool, env_float, env_int, env_list, env_str

# --- Core -------------------------------------------------------------------

APP_NAME = env_str("APP_NAME", "جاجو")
SECRET_KEY = env_str("DJANGO_SECRET_KEY")
DEBUG = env_bool("DJANGO_DEBUG", False)

if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = "insecure-dev-only-key-change-me"  # noqa: S105
    else:
        raise RuntimeError("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG is off.")

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")
FRONTEND_URL = env_str("FRONTEND_URL", "http://localhost:3000")

INSTALLED_APPS = [
    "config.mongo_apps.MongoAdminConfig",
    "config.mongo_apps.MongoAuthConfig",
    "config.mongo_apps.MongoContentTypesConfig",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django_mongodb_backend",
    # Third party
    "rest_framework",
    "drf_spectacular",
    "corsheaders",
    # Local
    "apps.core",
    "apps.accounts",
    "apps.places",
    "apps.chat",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# --- Database (MongoDB only) -------------------------------------------------

DATABASES = {
    "default": {
        "ENGINE": "django_mongodb_backend",
        "HOST": env_str("MONGODB_URI", "mongodb://localhost:27017/"),
        "NAME": env_str("MONGODB_DB_NAME", "travel_assistant"),
    },
}
DATABASE_ROUTERS = ["django_mongodb_backend.routers.MongoRouter"]
DEFAULT_AUTO_FIELD = "django_mongodb_backend.fields.ObjectIdAutoField"

MIGRATION_MODULES = {
    "admin": "mongo_migrations.admin",
    "auth": "mongo_migrations.auth",
    "contenttypes": "mongo_migrations.contenttypes",
}

# --- Auth --------------------------------------------------------------------

AUTH_USER_MODEL = "accounts.User"
AUTHENTICATION_BACKENDS = ["apps.accounts.backends.EmailOrPhoneBackend"]

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 8},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# --- i18n ---------------------------------------------------------------------

LANGUAGE_CODE = "fa"
TIME_ZONE = "Asia/Tehran"
USE_I18N = True
USE_TZ = True

# --- Static & media ----------------------------------------------------------

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = env_str("MEDIA_URL", "/media/")
MEDIA_ROOT = BASE_DIR / env_str("MEDIA_ROOT", "media")
# Public base URL used when building absolute media links for the frontend.
PUBLIC_BACKEND_URL = env_str("PUBLIC_BACKEND_URL", "http://localhost:8000")

# Storage backend is swappable: "local" today, "s3" later (see apps.core.storage).
STORAGE_BACKEND = env_str("STORAGE_BACKEND", "local")
STORAGES = {
    "default": {"BACKEND": "apps.core.storage.get_default_storage_class"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
# Let Django serve uploaded media itself (dev / single-container deploys only;
# put a CDN or reverse proxy in front for real production traffic).
SERVE_MEDIA = env_bool("SERVE_MEDIA", DEBUG)
MAX_UPLOAD_IMAGE_MB = env_int("MAX_UPLOAD_IMAGE_MB", 5)
# Business rules for listings: max menu items per place, max products per shop (0 = unlimited).
MENU_ITEMS_LIMIT = env_int("MENU_ITEMS_LIMIT", 7)
SHOP_ITEMS_LIMIT = env_int("SHOP_ITEMS_LIMIT", 10)
DATA_UPLOAD_MAX_MEMORY_SIZE = MAX_UPLOAD_IMAGE_MB * 1024 * 1024 + 1024 * 1024

# --- DRF / JWT / OpenAPI -----------------------------------------------------

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticatedOrReadOnly"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.StandardPagination",
    "PAGE_SIZE": 20,
    "EXCEPTION_HANDLER": "apps.core.exceptions.persian_exception_handler",
    "DEFAULT_THROTTLE_RATES": {
        "auth": env_str("THROTTLE_AUTH", "20/min"),
        "chat": env_str("THROTTLE_CHAT", "20/min"),
        "anon": env_str("THROTTLE_ANON", "60/min"),
        "contact": env_str("THROTTLE_CONTACT", "5/hour"),
        "user": env_str("THROTTLE_USER", "300/min"),
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=env_int("JWT_ACCESS_MINUTES", 15)),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=env_int("JWT_REFRESH_DAYS", 14)),
    "ROTATE_REFRESH_TOKENS": True,
    # Rotation + revocation is handled by apps.accounts.RevokedToken because
    # simplejwt's token_blacklist app hardcodes integer primary keys.
    "BLACKLIST_AFTER_ROTATION": False,
    "UPDATE_LAST_LOGIN": True,
    "SIGNING_KEY": env_str("JWT_SIGNING_KEY") or SECRET_KEY,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

JWT_REFRESH_REUSE_GRACE_SECONDS = env_int("JWT_REFRESH_REUSE_GRACE_SECONDS", 20)

SPECTACULAR_SETTINGS = {
    "TITLE": f"{APP_NAME} API",
    "DESCRIPTION": "API دستیار هوش مصنوعی سفر و معرفی مکان‌ها",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
}

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:3000")
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", "http://localhost:3000")

# Throttling needs a shared cache in production; locmem is fine for one process.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "default",
    }
}

# --- OpenAI (values only; never logged) --------------------------------------
# Admins can override model/limits at runtime via SiteSettings; these are the defaults.

OPENAI_API_KEY = env_str("OPENAI_API_KEY")
OPENAI_BASE_URL = env_str("OPENAI_BASE_URL")  # optional proxy/gateway
OPENAI_MODEL = env_str("OPENAI_MODEL") or "gpt-6.1-sol"
OPENAI_SUMMARY_MODEL = env_str("OPENAI_SUMMARY_MODEL") or "gpt-6-luna"
OPENAI_REASONING_EFFORT = env_str("OPENAI_REASONING_EFFORT") or "low"
# Empty = don't send temperature (many reasoning models reject it).
OPENAI_TEMPERATURE = env_str("OPENAI_TEMPERATURE", "")
OPENAI_MAX_OUTPUT_TOKENS = env_int("OPENAI_MAX_OUTPUT_TOKENS", 6000)
OPENAI_MAX_TOKENS_PER_REQUEST = env_int("OPENAI_MAX_TOKENS_PER_REQUEST", 60000)
OPENAI_MAX_TOOL_ROUNDS = env_int("OPENAI_MAX_TOOL_ROUNDS", 6)
OPENAI_TIMEOUT_SECONDS = env_float("OPENAI_TIMEOUT_SECONDS", 90)
OPENAI_MAX_RETRIES = env_int("OPENAI_MAX_RETRIES", 2)
# USD per 1M tokens: [input, cached_input, output]. Used only for cost estimates.
OPENAI_PRICING = env_str(
    "OPENAI_PRICING",
    '{"gpt-6.1-sol": [2, 0.1, 10], "gpt-6-luna": [0.1, 0.01, 0.5], "gpt-6-astra": [10, 1, 50]}',
)
CHAT_HISTORY_MESSAGES = env_int("CHAT_HISTORY_MESSAGES", 12)
CHAT_MAX_MESSAGE_CHARS = env_int("CHAT_MAX_MESSAGE_CHARS", 2000)
CHAT_DAILY_MESSAGE_LIMIT = env_int("CHAT_DAILY_MESSAGE_LIMIT", 100)

# --- Security hardening for non-debug deploys --------------------------------

if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = "DENY"

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": env_str("LOG_LEVEL", "INFO")},
    # HTTP client libraries log every request at INFO; keep them quiet.
    "loggers": {name: {"level": "WARNING"} for name in ("httpx", "httpx2", "openai", "httpcore")},
}
