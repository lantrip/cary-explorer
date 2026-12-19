"""URL routes."""

from django.urls import include, path

from accounts.views import me

urlpatterns = [path("api/me", me), path("", include("submissions.urls"))]
