"""Reject oversized request bodies with 413 before anything parses them."""

import io

from django.conf import settings
from django.http import JsonResponse


class BodySizeLimitMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method in ("POST", "PUT", "PATCH"):
            limit = settings.MAX_BODY_BYTES
            declared = request.META.get("CONTENT_LENGTH", "")
            if declared.isascii() and declared.isdigit():
                too_big = int(declared) > limit
            elif request.META.get("wsgi.input_terminated"):
                # No Content-Length but the server ends the stream (e.g. gunicorn, chunked):
                # read at most limit+1 bytes ourselves. Otherwise Django sees an empty body
                # and reading the raw socket could block forever.
                data = request.META["wsgi.input"].read(limit + 1)
                too_big = len(data) > limit
                request.META["CONTENT_LENGTH"] = str(len(data))
                request._stream = io.BytesIO(data)
            else:
                too_big = False
            if too_big:
                return JsonResponse({"detail": "Request body too large."}, status=413)
        return self.get_response(request)
