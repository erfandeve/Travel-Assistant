from django.contrib import admin

from .models import (
    Activity,
    Category,
    City,
    MenuItem,
    Place,
    PlaceImage,
    Province,
    Review,
    SavedItem,
    Tag,
)


@admin.register(Province)
class ProvinceAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "order"]
    search_fields = ["name", "slug"]


@admin.register(City)
class CityAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "province", "is_capital"]
    list_filter = ["is_capital", "province"]
    search_fields = ["name", "slug"]


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "parent", "kind", "order", "is_active"]
    list_filter = ["kind", "is_active"]
    search_fields = ["name", "slug"]


@admin.register(Tag)
class TagAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "kind"]
    list_filter = ["kind"]
    search_fields = ["name", "slug"]


class MenuItemInline(admin.TabularInline):
    model = MenuItem
    extra = 0
    fields = ["name", "section", "price", "is_signature", "is_available", "order"]


class ActivityInline(admin.TabularInline):
    model = Activity
    extra = 0
    fields = ["name", "price", "duration_minutes", "is_available", "order"]


class PlaceImageInline(admin.TabularInline):
    model = PlaceImage
    extra = 0
    fields = ["image", "caption", "order"]


@admin.register(Place)
class PlaceAdmin(admin.ModelAdmin):
    list_display = [
        "name",
        "city",
        "category",
        "status",
        "admin_score",
        "rank_score",
        "is_featured",
        "is_sample",
    ]
    list_filter = ["status", "is_featured", "is_sample", "category", "city"]
    search_fields = ["name", "address"]
    readonly_fields = ["rank_score", "user_rating_avg", "user_rating_count", "location"]
    inlines = [MenuItemInline, ActivityInline, PlaceImageInline]
    actions = ["approve"]

    @admin.action(description="تأیید مکان‌های انتخاب‌شده")
    def approve(self, request, queryset):
        for place in queryset:
            place.status = "approved"
            place.save(update_fields=["status"])


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ["place", "user", "rating", "is_visible", "created_at"]
    list_filter = ["rating", "is_visible"]


@admin.register(SavedItem)
class SavedItemAdmin(admin.ModelAdmin):
    list_display = ["user", "kind", "title", "created_at"]
    list_filter = ["kind"]
