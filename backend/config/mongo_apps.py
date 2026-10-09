"""AppConfigs that make Django/third-party contrib apps use ObjectId primary keys.

MongoDB has no auto-incrementing integers, so every model must use
``ObjectIdAutoField``. Contrib apps ship migrations with integer ids, which is why
their migrations are regenerated into ``mongo_migrations`` (see MIGRATION_MODULES).
"""

from django.contrib.admin.apps import AdminConfig
from django.contrib.auth.apps import AuthConfig
from django.contrib.contenttypes.apps import ContentTypesConfig

OBJECT_ID_FIELD = "django_mongodb_backend.fields.ObjectIdAutoField"


class MongoAdminConfig(AdminConfig):
    default_auto_field = OBJECT_ID_FIELD


class MongoAuthConfig(AuthConfig):
    default_auto_field = OBJECT_ID_FIELD


class MongoContentTypesConfig(ContentTypesConfig):
    default_auto_field = OBJECT_ID_FIELD
