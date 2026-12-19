"""Input validation and output shapes for submissions (camelCase JSON)."""

import math
import unicodedata
from datetime import timedelta
from urllib.parse import urlparse

from django.utils import timezone
from rest_framework import serializers

from .models import Submission

# First-pass box around the covered area; admins make the final call.
LON_RANGE = (-79.1, -78.1)
LAT_RANGE = (35.4, 36.2)
MAX_DAYS_AHEAD = 2 * 365
MIN_YEAR = 2000
# Bidirectional controls can disguise text from the reviewer.
BIDI = set("\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069")
EVENT_FIELDS = ("startsAt", "endsAt", "organiser")


def check_text(value, multiline=False):
    for ch in value:
        category = unicodedata.category(ch)
        if category == "Cs" or ch in BIDI or (category == "Cc" and not (multiline and ch == "\n")):
            raise serializers.ValidationError("Control characters are not allowed.")
    return value


class CleanChar(serializers.CharField):
    """Trimmed text without control characters (newlines allowed when multiline)."""

    def __init__(self, multiline=False, **kwargs):
        self.multiline = multiline
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if self.multiline:
            value = value.replace("\r\n", "\n").replace("\r", "\n")
        return check_text(value, self.multiline)


def optional_text(max_length, **kw):
    return CleanChar(max_length=max_length, required=False, allow_blank=True, **kw)


class HttpsUrlField(serializers.URLField):
    def to_internal_value(self, data):
        value = check_text(super().to_internal_value(data))
        parsed = urlparse(value)
        if parsed.scheme != "https" or parsed.username or parsed.password:
            raise serializers.ValidationError("Must be a plain https:// address.")
        return value


class Coordinate(serializers.FloatField):
    def __init__(self, low, high, **kwargs):
        self.low, self.high = low, high
        super().__init__(required=False, allow_null=True, **kwargs)

    def to_internal_value(self, data):
        try:
            value = super().to_internal_value(data)
        except OverflowError:  # an integer too large for a float
            raise serializers.ValidationError("Outside the covered area.") from None
        if not math.isfinite(value) or not self.low <= value <= self.high:
            raise serializers.ValidationError("Outside the covered area.")
        return value


class RejectUnknown:
    """Mixin: a body field the serializer does not declare is an error, by name."""

    def to_internal_value(self, data):
        if isinstance(data, dict):
            unknown = [k for k in data if k not in self.fields]
            if unknown:
                raise serializers.ValidationError(
                    {k: ["Unknown or not allowed field."] for k in unknown}
                )
        return super().to_internal_value(data)


class EventTime(serializers.DateTimeField):
    """Datetime kept within a sane range; extreme values are errors, never crashes."""

    def to_internal_value(self, data):
        try:
            value = super().to_internal_value(data)
            too_far = value > timezone.now() + timedelta(days=MAX_DAYS_AHEAD)
            too_early = value.year < MIN_YEAR
        except (OverflowError, ValueError):
            raise serializers.ValidationError("Date out of range.") from None
        if too_far or too_early:
            raise serializers.ValidationError("Date out of range.")
        return value


class ContentSerializer(RejectUnknown, serializers.Serializer):
    """Fields an editor may set, shared by submitting and admin editing."""

    allow_past_event = False

    kind = serializers.ChoiceField(choices=Submission.Kind.choices)
    title = CleanChar(max_length=120)
    category = optional_text(60)
    description = CleanChar(max_length=1000, multiline=True)
    reason = optional_text(500, multiline=True)
    website = HttpsUrlField(max_length=300, required=False, allow_blank=True)
    address = optional_text(200)
    lat = Coordinate(*LAT_RANGE)
    lon = Coordinate(*LON_RANGE)
    startsAt = EventTime(source="starts_at", required=False, allow_null=True)
    endsAt = EventTime(source="ends_at", required=False, allow_null=True)
    organiser = optional_text(120)

    def validate(self, attrs):
        if self.instance is not None:  # editing: check the merged result
            current = {f.source: getattr(self.instance, f.source) for f in self.fields.values()}
            attrs = {**current, **attrs}
        get = attrs.get
        errors = {}
        if (get("lat") is None) != (get("lon") is None):
            errors["lat" if get("lat") is None else "lon"] = "Give both lat and lon, or neither."
        elif not get("address") and get("lat") is None:
            errors["address"] = "Give an address or lat and lon."
        if get("kind") == "event":
            start, end = get("starts_at"), get("ends_at")
            if start is None:
                errors["startsAt"] = "Events need a start time."
            elif end is not None and end < start:
                errors["endsAt"] = "The end cannot be before the start."
            elif not self.allow_past_event and (end or start) < timezone.now():
                errors["startsAt"] = "That event is already over."
        else:
            for name in EVENT_FIELDS:
                if get(self.fields[name].source):
                    errors[name] = "Only events may have this field."
        if errors:
            raise serializers.ValidationError(errors)
        return super().validate(attrs)


class SubmitSerializer(ContentSerializer):
    contactName = optional_text(100, source="contact_name")
    contactEmail = serializers.EmailField(source="contact_email", max_length=254)
    company_fax = serializers.CharField(required=False, allow_blank=True, write_only=True)


class EditSerializer(ContentSerializer):
    allow_past_event = True


class ActionSerializer(RejectUnknown, serializers.Serializer):
    version = serializers.IntegerField(min_value=1)
    note = CleanChar(max_length=500, multiline=True, required=False, allow_blank=True)


class ListItemSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    kind = serializers.CharField()
    status = serializers.CharField()
    title = serializers.CharField()
    category = serializers.CharField()
    version = serializers.IntegerField()
    createdAt = serializers.DateTimeField(source="created_at")


class DetailSerializer(ListItemSerializer):
    description = serializers.CharField()
    reason = serializers.CharField()
    website = serializers.CharField()
    address = serializers.CharField()
    lat = serializers.FloatField()
    lon = serializers.FloatField()
    startsAt = EventTime(source="starts_at")
    endsAt = EventTime(source="ends_at")
    organiser = serializers.CharField()
    contactName = serializers.CharField(source="contact_name")
    contactEmail = serializers.CharField(source="contact_email")
    submitterSub = serializers.CharField(source="submitter_sub")
    reviewNote = serializers.CharField(source="review_note")
    reviewedBy = serializers.CharField(source="reviewed_by")
    reviewedByName = serializers.CharField(source="reviewed_by_name")
    updatedAt = serializers.DateTimeField(source="updated_at")
    reviewedAt = serializers.DateTimeField(source="reviewed_at")
    contactErasedAt = serializers.DateTimeField(source="contact_erased_at")
