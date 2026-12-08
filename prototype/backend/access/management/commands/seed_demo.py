from django.core.management.base import BaseCommand
from django.db import transaction

from access.demo import apply, replace_samples
from access.models import DemoSettings


class Command(BaseCommand):
    help = "Initialize the sample records. Pass --reset to replace existing demo data."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true")

    @transaction.atomic
    def handle(self, *args, **options):
        _, created = DemoSettings.objects.get_or_create(pk=1)
        if created:
            replace_samples()
        elif options["reset"]:
            apply("reset", {})
        self.stdout.write("Gatehouse sample data is ready.")
