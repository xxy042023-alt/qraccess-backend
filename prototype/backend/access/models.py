import uuid

from django.db import models
from django.db.models import Q


class DemoSettings(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1)
    revision = models.PositiveBigIntegerField(default=0)
    ttl = models.PositiveSmallIntegerField(default=30)
    timeout = models.PositiveSmallIntegerField(default=3)
    unlock = models.PositiveSmallIntegerField(default=5)


class Facility(models.Model):
    id = models.SlugField(primary_key=True)
    name = models.CharField(max_length=80)


class Account(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "Active"
        PENDING = "Pending"
        REJECTED = "Rejected"
        SUSPENDED = "Suspended"

    id = models.SlugField(primary_key=True)
    name = models.CharField(max_length=60)
    email = models.EmailField(unique=True)
    status = models.CharField(max_length=9, choices=Status.choices)
    biometric = models.BooleanField(default=False)
    application = models.BooleanField(default=False)
    permissions = models.ManyToManyField(Facility, blank=True)


class Room(models.Model):
    id = models.SlugField(primary_key=True)
    facility = models.ForeignKey(Facility, on_delete=models.CASCADE)
    name = models.CharField(max_length=80)
    number = models.CharField(max_length=16)
    entry = models.CharField(max_length=80)
    capacity = models.PositiveSmallIntegerField()
    requires_booking = models.BooleanField(default=True)
    is_open = models.BooleanField(default=True)
    unlocked_until = models.DateTimeField(null=True)


class Booking(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(Account, on_delete=models.CASCADE)
    room = models.ForeignKey(Room, on_delete=models.CASCADE)
    slot = models.CharField(max_length=5, choices=[("now", "Current demo slot"), ("later", "Next demo slot")])
    created_at = models.DateTimeField()
    cancelled = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["room", "slot"], condition=Q(cancelled=False), name="one_active_room_booking"
            ),
        ]


class Credential(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(Account, on_delete=models.CASCADE)
    room = models.ForeignKey(Room, on_delete=models.CASCADE)
    created_at = models.DateTimeField()
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True)
    revoked = models.BooleanField(default=False)


class AccessEvent(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(Account, null=True, on_delete=models.SET_NULL)
    room = models.ForeignKey(Room, on_delete=models.CASCADE)
    status = models.CharField(max_length=8)
    kind = models.CharField(max_length=16)
    reason = models.CharField(max_length=180)
    created_at = models.DateTimeField()
