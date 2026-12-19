"""Blank contact details on submissions reviewed long ago."""

from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from submissions.models import Submission


class Command(BaseCommand):
    help = "Erase contact details of submissions reviewed more than N days ago."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=settings.CONTACT_RETENTION_DAYS)

    def handle(self, *args, days, **options):
        if days < 1:
            raise CommandError("--days must be at least 1.")
        now = timezone.now()
        count = (
            Submission.objects.filter(
                reviewed_at__lt=now - timedelta(days=days), contact_erased_at__isnull=True
            )
            .exclude(status=Submission.Status.PENDING)
            .update(
                contact_name="",
                contact_email="",
                submitter_sub="",
                contact_erased_at=now,
                updated_at=now,
            )
        )
        self.stdout.write(str(count))
