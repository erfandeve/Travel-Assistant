from bson import ObjectId
from bson.errors import InvalidId


def parse_object_id(value) -> ObjectId | None:
    """Return an ObjectId for a valid 24-hex string (or ObjectId), else None."""
    if isinstance(value, ObjectId):
        return value
    try:
        return ObjectId(str(value))
    except (InvalidId, TypeError):
        return None
