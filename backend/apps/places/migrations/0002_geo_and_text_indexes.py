"""MongoDB-specific indexes Django's Index API can't express.

* ``place_location_2dsphere`` — for $geoNear / "near me" queries on the GeoJSON point.
* ``place_text`` — weighted full-text index used by search and the AI tools. Persian has no
  stemmer in MongoDB, so ``default_language`` is "none" (tokenise only, no stop words).
"""

from django.db import migrations

GEO_INDEX = "place_location_2dsphere"
TEXT_INDEX = "place_text"


def create_indexes(apps, schema_editor):
    collection = schema_editor.connection.get_collection("places_place")
    collection.create_index([("location", "2dsphere")], name=GEO_INDEX, sparse=True)
    collection.create_index(
        [
            ("name", "text"),
            ("tags", "text"),
            ("short_description", "text"),
            ("description", "text"),
            ("address", "text"),
        ],
        name=TEXT_INDEX,
        weights={"name": 10, "tags": 6, "short_description": 3, "description": 1, "address": 1},
        default_language="none",
    )
    menu = schema_editor.connection.get_collection("places_menuitem")
    menu.create_index(
        [("name", "text"), ("description", "text")],
        name="menuitem_text",
        weights={"name": 5, "description": 1},
        default_language="none",
    )


def drop_indexes(apps, schema_editor):
    collection = schema_editor.connection.get_collection("places_place")
    for name in (GEO_INDEX, TEXT_INDEX):
        collection.drop_index(name)
    schema_editor.connection.get_collection("places_menuitem").drop_index("menuitem_text")


class Migration(migrations.Migration):
    dependencies = [("places", "0001_initial")]

    operations = [migrations.RunPython(create_indexes, drop_indexes)]
