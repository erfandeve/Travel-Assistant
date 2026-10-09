"""Storage abstraction.

All file fields use Django's ``default`` storage, which is built here based on
``STORAGE_BACKEND``. Today only local filesystem storage is wired; an S3-compatible
backend (e.g. ``django-storages``' S3Storage pointed at MinIO/Arvan/Liara) can be
added in ``_build_s3`` without touching any model code.
"""

from django.conf import settings
from django.core.files.storage import FileSystemStorage, Storage


class LocalMediaStorage(FileSystemStorage):
    """Local disk storage that returns absolute URLs usable by the frontend."""

    def url(self, name):
        relative = super().url(name)
        if relative.startswith("http"):
            return relative
        return f"{settings.PUBLIC_BACKEND_URL.rstrip('/')}{relative}"


def _build_s3(**options) -> Storage:  # pragma: no cover - not enabled yet
    try:
        from storages.backends.s3 import S3Storage
    except ImportError as exc:
        raise RuntimeError(
            "STORAGE_BACKEND=s3 requires `pip install django-storages[s3]`."
        ) from exc
    return S3Storage(**options)


def get_default_storage_class(**options) -> Storage:
    """Factory referenced from settings.STORAGES['default']['BACKEND']."""
    backend = getattr(settings, "STORAGE_BACKEND", "local")
    if backend == "s3":
        return _build_s3(**options)
    return LocalMediaStorage(**options)
