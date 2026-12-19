"""Submission endpoints: public submit, admin review."""

import uuid

from django.conf import settings
from django.db import transaction
from django.db.models import Case, IntegerField, When
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.fields import empty
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole

from .models import Submission
from .serializers import (
    ActionSerializer,
    DetailSerializer,
    EditSerializer,
    ListItemSerializer,
    SubmitSerializer,
)
from .throttles import SubmitThrottle

PAGE_SIZE = 25
MAX_PAGE = 10000
S = Submission.Status
# action -> (target status, statuses it may start from)
ACTIONS = {
    "approve": (S.APPROVED, {S.PENDING, S.REJECTED, S.REMOVED}),
    "reject": (S.REJECTED, {S.PENDING}),
    "remove": (S.REMOVED, {S.APPROVED}),
}


class SignInOrOpen(BasePermission):
    def has_permission(self, request, view):
        return not settings.SUBMISSIONS_REQUIRE_SIGN_IN or request.user is not None


class SubmitView(APIView):
    permission_classes = [SignInOrOpen]
    throttle_classes = [SubmitThrottle]

    def post(self, request):
        data = request.data
        if isinstance(data, dict) and data.get("company_fax"):
            # Honeypot: look like a success, save nothing.
            return Response({"id": uuid.uuid4(), "status": S.PENDING}, status=201)
        ser = SubmitSerializer(data=data)
        ser.is_valid(raise_exception=True)
        fields = {k: v for k, v in ser.validated_data.items() if k != "company_fax"}
        sub = Submission.objects.create(
            submitter_sub=request.user.sub if request.user else "", **fields
        )
        return Response({"id": sub.id, "status": sub.status}, status=201)


def conflict(sub, detail):
    return Response({"detail": detail, "version": sub.version}, status=status.HTTP_409_CONFLICT)


def take_version(data):
    """Pop and validate `version` from a body dict."""
    try:
        return serializers.IntegerField(min_value=1).run_validation(data.pop("version", empty))
    except serializers.ValidationError as exc:
        raise serializers.ValidationError({"version": exc.detail}) from None


class AdminListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = Submission.objects.all()
        for name, choices in (("status", S), ("kind", Submission.Kind)):
            value = request.query_params.get(name)
            if value:
                if value not in choices.values:
                    raise serializers.ValidationError({name: "Invalid value."})
                qs = qs.filter(**{name: value})
        page = request.query_params.get("page", "1")
        if not (page.isascii() and page.isdigit() and 1 <= int(page) <= MAX_PAGE):
            raise serializers.ValidationError({"page": f"Must be a number from 1 to {MAX_PAGE}."})
        page = int(page)
        rank = Case(When(status=S.PENDING, then=0), default=1, output_field=IntegerField())
        qs = qs.annotate(rank=rank).order_by("rank", "-created_at")
        start = (page - 1) * PAGE_SIZE
        return Response(
            {
                "results": ListItemSerializer(qs[start : start + PAGE_SIZE], many=True).data,
                "page": page,
                "pageSize": PAGE_SIZE,
                "count": qs.count(),
                "pendingCount": Submission.objects.filter(status=S.PENDING).count(),
            }
        )


class AdminDetailView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request, pk):
        return Response(DetailSerializer(get_object_or_404(Submission, pk=pk)).data)

    def patch(self, request, pk):
        data = request.data
        if not isinstance(data, dict):
            raise serializers.ValidationError("Expected a JSON object.")
        data = dict(data)
        version = take_version(data)
        with transaction.atomic():
            sub = get_object_or_404(Submission.objects.select_for_update(), pk=pk)
            if sub.version != version:
                return conflict(sub, "Stale version.")
            ser = EditSerializer(sub, data=data, partial=True)
            ser.is_valid(raise_exception=True)
            for key, value in ser.validated_data.items():
                setattr(sub, key, value)
            sub.version += 1
            sub.save()
        return Response(DetailSerializer(sub).data)


class AdminActionView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk, action):
        if action not in ACTIONS:
            return Response({"detail": "Not found."}, status=404)
        target, allowed_from = ACTIONS[action]
        ser = ActionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        with transaction.atomic():
            sub = get_object_or_404(Submission.objects.select_for_update(), pk=pk)
            if sub.version != ser.validated_data["version"]:
                return conflict(sub, "Stale version.")
            if sub.status not in allowed_from:
                return conflict(sub, f"Cannot {action} a {sub.status} submission.")
            sub.status = target
            sub.review_note = ser.validated_data.get("note", "")
            # Truncated to the column length so a long claim cannot cause a 500.
            sub.reviewed_by = request.user.sub[:255]
            sub.reviewed_by_name = request.user.username[:255]
            sub.reviewed_at = timezone.now()
            sub.version += 1
            sub.save()
        return Response(DetailSerializer(sub).data)
