"""Rate limit for new submissions."""

import hashlib

from rest_framework.throttling import SimpleRateThrottle


class SubmitThrottle(SimpleRateThrottle):
    scope = "submit"

    def get_cache_key(self, request, view):
        user = request.user
        who = f"sub:{user.sub}" if user else f"ip:{self.get_ident(request)}"
        # Hashed so an address never sits in a cache key; the cache is memory only.
        return f"throttle_submit_{hashlib.sha256(who.encode()).hexdigest()}"
