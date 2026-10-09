from rest_framework.permissions import SAFE_METHODS, BasePermission


class IsAdminRole(BasePermission):
    message = "این بخش فقط برای مدیران سایت در دسترس است."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_admin_role)


class IsBusinessOwner(BasePermission):
    message = "این بخش فقط برای صاحبان کسب‌وکار در دسترس است."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user and user.is_authenticated and (user.is_business_owner or user.is_admin_role)
        )


class IsOwnerOrAdmin(BasePermission):
    """Object-level: only the object's owner (``owner`` or ``user`` attr) or an admin."""

    message = "شما فقط می‌توانید موارد متعلق به خودتان را تغییر دهید."
    owner_attrs = ("owner_id", "user_id")

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.is_admin_role:
            return True
        for attr in self.owner_attrs:
            if hasattr(obj, attr):
                return getattr(obj, attr) == user.pk
        return False


class ReadOnly(BasePermission):
    def has_permission(self, request, view):
        return request.method in SAFE_METHODS


class IsAdminOrReadOnly(BasePermission):
    message = IsAdminRole.message

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        user = request.user
        return bool(user and user.is_authenticated and user.is_admin_role)
