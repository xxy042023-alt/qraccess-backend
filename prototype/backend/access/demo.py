import re
import uuid
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from .models import AccessEvent, Account, Booking, Credential, DemoSettings, Facility, Room

PREFIX = "GATEHOUSE-DEMO:"
LIMITS = {"ttl": (5, 300), "timeout": (1, 10), "unlock": (2, 30)}


class DemoError(ValueError):
    pass


def millis(value):
    return int(value.timestamp() * 1000) if value else None


def snapshot(settings):
    accounts = Account.objects.order_by("name").prefetch_related("permissions")
    rooms = list(Room.objects.select_related("facility").order_by("id"))
    return {
        "revision": settings.revision,
        "policy": {field: getattr(settings, field) for field in LIMITS},
        "facilities": list(Facility.objects.order_by("name").values("id", "name")),
        "users": [
            dict(id=a.pk, name=a.name, email=a.email, status=a.status, biometric=a.biometric,
                 application=a.application, permissions=[p.pk for p in a.permissions.all()])
            for a in accounts
        ],
        "rooms": [
            dict(id=r.pk, facility=r.facility_id, name=r.name, number=r.number, entry=r.entry,
                 capacity=r.capacity, book=r.requires_booking, open=r.is_open)
            for r in rooms
        ],
        "bookings": [
            dict(id=str(b.pk), roomId=b.room_id, userId=b.user_id, slot=b.slot, cancelled=b.cancelled)
            for b in Booking.objects.order_by("-created_at")
        ],
        "events": [event_data(e) for e in AccessEvent.objects.order_by("-created_at")[:250]],
        "doors": {r.pk: {"until": millis(r.unlocked_until)} for r in rooms if r.unlocked_until},
        "latestPasses": latest_passes(rooms),
    }


def latest_passes(rooms):
    credentials = (
        Credential.objects.filter(revoked=False, room__in=rooms)
        .order_by("room_id", "-created_at", "-id").distinct("room_id")
    )
    return {c.room_id: pass_data(c) for c in credentials}


def pass_data(c):
    return dict(id=str(c.pk), code=PREFIX + str(c.pk), roomId=c.room_id, userId=c.user_id,
                issuedAt=millis(c.created_at), expiresAt=millis(c.expires_at), usedAt=millis(c.used_at))


def event_data(e):
    return dict(id=str(e.pk), userId=e.user_id, roomId=e.room_id, status=e.status, type=e.kind,
                reason=e.reason, time=millis(e.created_at))


def replace_samples():
    AccessEvent.objects.all().delete()
    Credential.objects.all().delete()
    Booking.objects.all().delete()
    Account.objects.all().delete()
    Room.objects.all().delete()
    Facility.objects.all().delete()
    library = Facility.objects.create(id="library", name="Campus Library")
    lab = Facility.objects.create(id="lab", name="Innovation Centre")
    student = Account.objects.create(id="student", name="Alex Morgan", email="alex@example.test",
                                     status=Account.Status.ACTIVE, biometric=True)
    student.permissions.set([library, lab])
    Account.objects.create(id="new-student", name="Sam Rivera", email="sam@example.test",
                           status=Account.Status.PENDING, application=True)
    atlas = Room.objects.create(id="atlas", facility=library, name="Atlas Study Room", number="L2-04",
                                entry="Library East", capacity=6)
    commons = Room.objects.create(id="commons", facility=library, name="Library Commons", number="L1-01",
                                  entry="Library North", capacity=12, requires_booking=False)
    Room.objects.create(id="lab", facility=lab, name="Innovation Lab", number="T1-02", entry="Lab West", capacity=8)
    now = timezone.now()
    AccessEvent.objects.bulk_create([
        AccessEvent(user=student, room=commons, status="Approved", kind="Entry",
                    reason="Permission and facility rules satisfied.", created_at=now - timedelta(minutes=18)),
        AccessEvent(user=student, room=atlas, status="Denied", kind="Booking",
                    reason="A current booking is required.", created_at=now - timedelta(minutes=63)),
    ])


def locked_settings():
    # All demo writes serialize through this row, including bookings, scans and resets.
    return DemoSettings.objects.select_for_update().get(pk=1)


def lookup(model, value, message):
    item = model.objects.filter(pk=value).first() if isinstance(value, str) else None
    if item is None:
        raise DemoError(message)
    return item


def clean(data, key, limit):
    value = data.get(key)
    return value.strip()[:limit] if isinstance(value, str) else ""


def permitted(user, room):
    return user.permissions.filter(pk=room.facility_id).exists()


def register(data):
    name, email = clean(data, "name", 60), clean(data, "email", 80).lower()
    if not name or not re.fullmatch(r"[a-z0-9][a-z0-9._+\-]*@example\.test", email):
        raise DemoError("Enter a sample name and an @example.test email.")
    if Account.objects.filter(email=email).exists():
        raise DemoError("This sample email already has an application or account.")
    user = Account.objects.create(id=uuid.uuid4().hex, name=name, email=email,
                                  status=Account.Status.PENDING, application=True)
    return {"id": user.pk}


def edit_account(action, data):
    user = lookup(Account, data.get("userId"), "Choose a sample account.")
    status = Account.Status
    if action == "review":
        choice = data.get("status")
        if user.status != status.PENDING or choice not in (status.ACTIVE, status.REJECTED):
            raise DemoError("Choose a pending application and a valid decision.")
        user.status = choice
        user.save(update_fields=["status"])
    elif action == "permission":
        if user.status not in (status.ACTIVE, status.SUSPENDED):
            raise DemoError("Choose a registered account.")
        facility = lookup(Facility, data.get("facility"), "Choose a facility.")
        if user.permissions.filter(pk=facility.pk).exists():
            user.permissions.remove(facility)
        else:
            user.permissions.add(facility)
    elif action == "account":
        if user.status not in (status.ACTIVE, status.SUSPENDED):
            raise DemoError("Choose a registered account.")
        user.status = status.SUSPENDED if user.status == status.ACTIVE else status.ACTIVE
        user.save(update_fields=["status"])
    else:
        if user.status != status.ACTIVE:
            raise DemoError("An active account is required.")
        user.biometric = not user.biometric
        user.save(update_fields=["biometric"])
        if not user.biometric:
            Credential.objects.filter(user=user, used_at=None).update(revoked=True)


def student_action(action, data, settings, now):
    user = lookup(Account, data.get("userId"), "Choose a sample account.")
    if user.status != Account.Status.ACTIVE:
        raise DemoError("An active account is required.")
    if action == "cancel":
        booking_id = uuid_value(data.get("bookingId"))
        count = Booking.objects.filter(pk=booking_id, user=user, cancelled=False).update(cancelled=True)
        if not count:
            raise DemoError("This booking is unavailable.")
        return None
    room = lookup(Room, data.get("roomId"), "Choose an entrance.")
    if action == "booking":
        slot = data.get("slot")
        if slot not in ("now", "later"):
            raise DemoError("Choose a time slot.")
        if not room.requires_booking or not room.is_open or not permitted(user, room):
            raise DemoError("This room is unavailable to your account.")
        if Booking.objects.filter(room=room, slot=slot, cancelled=False).exists():
            raise DemoError("This time slot is already booked.")
        booking = Booking.objects.create(user=user, room=room, slot=slot, created_at=now)
        return {"id": str(booking.pk)}
    if not user.biometric or data.get("biometric") != "demo-pass":
        raise DemoError("Complete the demo biometric check first.")
    return pass_data(Credential.objects.create(
        user=user, room=room, created_at=now, expires_at=now + timedelta(seconds=settings.ttl)
    ))


def uuid_value(value):
    try:
        return uuid.UUID(value) if isinstance(value, str) else None
    except ValueError:
        return None


def decision_reason(credential, room, scenario, now):
    scripted = {
        "unreadable": ("Unreadable", "The QR could not be read. Present the code again."),
        "timeout": ("Timeout", "Verification timed out. A new scan is required."),
        "mismatch": ("Response", "The simulated authorization response does not match this entrance."),
    }
    if scenario in scripted:
        return scripted[scenario]
    if not credential:
        return "Credential", "QR credential was not issued by this demo."
    user = credential.user
    if credential.used_at:
        return "Replay", "This QR has already been used. Generate a new code."
    if credential.expires_at <= now:
        return "Expiry", "This QR has expired. Generate a new code."
    if credential.revoked or user.status != Account.Status.ACTIVE or not user.biometric:
        return "Account", "The account or demo device is inactive."
    if credential.room_id != room.pk:
        return "Entrance", "This QR was issued for a different entrance."
    if not permitted(user, room):
        return "Permission", "Your account has no permission for this facility."
    if not room.is_open:
        return "Hours", "This facility is currently closed."
    if room.requires_booking and not Booking.objects.filter(room=room, user=user, slot="now", cancelled=False).exists():
        return "Booking", "A current booking is required."
    return "Entry", "Permission and facility rules satisfied."


def scan(data, settings, now):
    room = lookup(Room, data.get("roomId"), "Choose an entrance.")
    scenario = data.get("scenario", "normal")
    if scenario not in ("normal", "unreadable", "timeout", "mismatch"):
        raise DemoError("Choose a scan scenario.")
    code = clean(data, "code", 160)
    if not code and scenario == "normal":
        raise DemoError("Scan or enter a demo credential.")
    token_id = uuid_value(code.removeprefix(PREFIX)) if code.startswith(PREFIX) else None
    credential = Credential.objects.select_related("user").filter(pk=token_id).first() if token_id else None
    kind, reason = decision_reason(credential, room, scenario, now)
    approved = kind == "Entry"
    if approved:
        credential.used_at = now
        credential.save(update_fields=["used_at"])
        room.unlocked_until = now + timedelta(seconds=settings.unlock)
        room.save(update_fields=["unlocked_until"])
    return event_data(AccessEvent.objects.create(
        user=credential.user if credential else None, room=room, status="Approved" if approved else "Denied",
        kind=kind, reason=reason, created_at=now,
    ))


@transaction.atomic
def apply(action, data):
    settings = locked_settings()
    now = timezone.now()
    result = None
    if action == "register":
        result = register(data)
    elif action in ("review", "permission", "account", "biometric"):
        edit_account(action, data)
    elif action in ("booking", "cancel", "issue"):
        result = student_action(action, data, settings, now)
    elif action == "scan":
        result = scan(data, settings, now)
    elif action == "room":
        room = lookup(Room, data.get("roomId"), "Choose an entrance.")
        room.is_open = not room.is_open
        room.save(update_fields=["is_open"])
    elif action == "policy":
        for field, (low, high) in LIMITS.items():
            value = data.get(field)
            if isinstance(value, str) and re.fullmatch(r"[0-9]{1,3}", value):
                value = int(value)
            if type(value) is not int or not low <= value <= high:
                raise DemoError(f"{field} must be a whole number from {low} to {high} seconds.")
            setattr(settings, field, value)
    elif action == "reset":
        replace_samples()
        for field in LIMITS:
            setattr(settings, field, DemoSettings._meta.get_field(field).default)
    else:
        raise DemoError("Unknown demonstration action.")
    settings.revision += 1
    settings.save()
    return {"result": result, "state": snapshot(settings)}
