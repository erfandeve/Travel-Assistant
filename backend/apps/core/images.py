"""Image validation and processing (Pillow).

Uploads are verified, auto-rotated (EXIF), downscaled and re-encoded as WebP. That strips
metadata (GPS etc.), caps storage size and neutralises malformed files.
"""

import io
import uuid

from django.conf import settings
from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import serializers

Image.MAX_IMAGE_PIXELS = 40_000_000  # guard against decompression bombs

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_SIDE = 1920
WEBP_QUALITY = 82

THUMB_SIZES = {
    "card": (640, 400),
    "square": (320, 320),
    "logo": (160, 160),
}


def _open(file) -> Image.Image:
    file.seek(0)
    try:
        probe = Image.open(file)
        probe.verify()  # detects truncated / corrupt files
        file.seek(0)
        image = Image.open(file)
        fmt = image.format
        image.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise serializers.ValidationError("فایل انتخاب‌شده تصویر معتبری نیست.") from exc
    if fmt not in ALLOWED_FORMATS:
        raise serializers.ValidationError("فقط تصاویر JPG، PNG یا WebP پذیرفته می‌شوند.")
    return image


def _to_webp(image: Image.Image) -> bytes:
    image = ImageOps.exif_transpose(image)
    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
    buffer = io.BytesIO()
    image.save(buffer, format="WEBP", quality=WEBP_QUALITY, method=4)
    return buffer.getvalue()


def validate_and_process_upload(file, max_side: int = MAX_SIDE) -> ContentFile:
    """Validate an uploaded image and return a normalised WebP ``ContentFile``."""
    max_bytes = settings.MAX_UPLOAD_IMAGE_MB * 1024 * 1024
    if getattr(file, "size", 0) > max_bytes:
        raise serializers.ValidationError(
            f"حجم تصویر باید کمتر از {settings.MAX_UPLOAD_IMAGE_MB} مگابایت باشد."
        )
    image = _open(file)
    image.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    return ContentFile(_to_webp(image), name=f"{uuid.uuid4().hex}.webp")


def make_thumbnail(source, size: tuple[int, int], crop: bool = True) -> ContentFile:
    """Build a WebP thumbnail from a stored FieldFile (or any file-like object)."""
    source.open("rb")
    try:
        image = Image.open(source)
        image.load()
    finally:
        source.close()
    image = ImageOps.exif_transpose(image)
    if crop:
        image = ImageOps.fit(image, size, Image.Resampling.LANCZOS, centering=(0.5, 0.5))
    else:
        image.thumbnail(size, Image.Resampling.LANCZOS)
    return ContentFile(_to_webp(image), name=f"{uuid.uuid4().hex}.webp")


class ThumbnailMixin:
    """Regenerates thumbnail fields whenever their source image changes.

    Subclasses declare ``THUMBNAILS = {"source_field": ("thumb_field", "card"), ...}``.
    """

    THUMBNAILS: dict[str, tuple[str, str]] = {}

    @classmethod
    def from_db(cls, db, field_names, values, *args, **kwargs):
        instance = super().from_db(db, field_names, values, *args, **kwargs)
        instance._image_snapshot = {
            src: getattr(instance, src).name if src in field_names else None
            for src in cls.THUMBNAILS
        }
        return instance

    def _sync_thumbnails(self) -> list[str]:
        changed: list[str] = []
        snapshot = getattr(self, "_image_snapshot", {})
        for src, (thumb, size_key) in self.THUMBNAILS.items():
            source = getattr(self, src)
            thumb_field = getattr(self, thumb)
            if not source:
                if thumb_field:
                    thumb_field.delete(save=False)
                    changed.append(thumb)
                continue
            if source.name != snapshot.get(src) or not thumb_field:
                if thumb_field:
                    thumb_field.delete(save=False)
                content = make_thumbnail(source, THUMB_SIZES[size_key], crop=size_key != "logo")
                thumb_field.save(content.name, content, save=False)
                changed.append(thumb)
        return changed

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)  # sources must be stored before thumbnails are made
        changed = self._sync_thumbnails()
        if changed:
            super().save(update_fields=changed)
        self._image_snapshot = {src: getattr(self, src).name for src in self.THUMBNAILS}
