from django.conf import settings
from django.db import models
from facilities.models import Facility, DoorController

class AccessPermission(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="permissions")
    facility = models.ForeignKey(Facility, on_delete=models.CASCADE, related_name="permissions")
    granted_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="granted_permissions")
    granted_at = models.DateTimeField(auto_now_add=True)
    valid_from = models.DateTimeField(null=True, blank=True)
    valid_until = models.DateTimeField(null=True, blank=True)
    is_revoked = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "facility"], name="unique_user_facility_permission")]

    def __str__(self):
        return f"{self.user.username} -> {self.facility.name}"


class AccessEvent(models.Model):
    DECISION_CHOICES = [("GRANTED", "Granted"), ("DENIED", "Denied")]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    door_controller = models.ForeignKey(DoorController, null=True, blank=True, on_delete=models.SET_NULL)
    request_id = models.CharField(max_length=100)
    decision = models.CharField(max_length=10, choices=DECISION_CHOICES)
    reason = models.CharField(max_length=100, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M} {self.decision} ({self.reason})"