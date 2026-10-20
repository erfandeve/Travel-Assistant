from django.contrib import admin

from .models import ContactMessage, SiteSettings


@admin.register(SiteSettings)
class SiteSettingsAdmin(admin.ModelAdmin):
    list_display = [
        "__str__",
        "ranking_weight_admin",
        "ranking_weight_user",
        "ranking_weight_featured",
    ]

    def has_add_permission(self, request):
        return not SiteSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(ContactMessage)
class ContactMessageAdmin(admin.ModelAdmin):
    list_display = ["name", "contact", "subject", "is_read", "created_at"]
    list_filter = ["is_read"]
    search_fields = ["name", "contact", "subject", "message"]
