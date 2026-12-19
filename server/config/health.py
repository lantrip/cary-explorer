"""Probe endpoints served before host validation, so kubelet probes by pod IP work."""

from django.db import connection
from django.http import JsonResponse


class HealthMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method in ("GET", "HEAD"):
            if request.path == "/healthz":
                return JsonResponse({"status": "ok"})
            if request.path == "/readyz":
                return self.ready()
        return self.get_response(request)

    @staticmethod
    def ready():
        try:
            with connection.cursor() as cursor:  # ensure_connection misses dead connections
                cursor.execute("SELECT 1")
        except Exception:
            # No details: this endpoint is unauthenticated.
            return JsonResponse({"status": "unavailable"}, status=503)
        return JsonResponse({"status": "ok"})
