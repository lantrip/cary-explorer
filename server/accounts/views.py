"""API views."""

from rest_framework.decorators import api_view
from rest_framework.response import Response


@api_view(["GET"])
def me(request):
    user = request.user
    return Response({"sub": user.sub, "username": user.username, "isAdmin": user.is_admin})
