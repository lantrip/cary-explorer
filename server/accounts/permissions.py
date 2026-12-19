"""Role-based permissions."""

from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    def has_permission(self, request, view):
        return bool(getattr(request.user, "is_admin", False))
