"""The Submission model."""

import uuid

from django.db import models
from django.db.models import F, Q


class Submission(models.Model):
    class Kind(models.TextChoices):
        PLACE = "place"
        BUSINESS = "business"
        EVENT = "event"

    class Status(models.TextChoices):
        PENDING = "pending"
        APPROVED = "approved"
        REJECTED = "rejected"
        REMOVED = "removed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=10, choices=Kind.choices)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    version = models.PositiveIntegerField(default=1)

    title = models.CharField(max_length=120)
    category = models.CharField(max_length=60, blank=True)
    description = models.CharField(max_length=1000)
    reason = models.CharField(max_length=500, blank=True)
    website = models.URLField(max_length=300, blank=True)
    address = models.CharField(max_length=200, blank=True)
    lat = models.FloatField(null=True, blank=True)
    lon = models.FloatField(null=True, blank=True)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    organiser = models.CharField(max_length=120, blank=True)

    # Private: never part of any public output.
    contact_name = models.CharField(max_length=100, blank=True)
    contact_email = models.EmailField(blank=True)
    submitter_sub = models.CharField(max_length=255, blank=True)
    review_note = models.CharField(max_length=500, blank=True)
    reviewed_by = models.CharField(max_length=255, blank=True)
    reviewed_by_name = models.CharField(max_length=255, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    contact_erased_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["status", "created_at"])]
        constraints = [
            models.CheckConstraint(
                condition=Q(lat__isnull=True, lon__isnull=True)
                | Q(lat__isnull=False, lon__isnull=False),
                name="submission_lat_lon_together",
            ),
            models.CheckConstraint(
                condition=Q(starts_at__isnull=True)
                | Q(ends_at__isnull=True)
                | Q(ends_at__gte=F("starts_at")),
                name="submission_end_not_before_start",
            ),
        ]
