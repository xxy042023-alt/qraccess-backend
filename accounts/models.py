from django.contrib.auth.models import AbstractUser
from django.db import models

class User(AbstractUser):
    ROLE_CHOICES = [("USER", "User"), ("ADMIN", "System Administrator")]
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default="USER")
    is_suspended = models.BooleanField(default=False)

class RegistrationApplication(models.Model):
    STATUS_CHOICES = [("PENDING", "Pending"), ("APPROVED", "Approved"), ("REJECTED", "Rejected"),]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="registration")
    ic_front = models.FileField(upload_to="id_docs/", blank=True)
    ic_back = models.FileField(upload_to="id_docs/", blank=True)
    selfie_with_ic = models.FileField(upload_to="id_docs/", blank=True)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="PENDING")
    submitted_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviewed_applications")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    remarks = models.TextField(blank=True)

    def __str__(self):
        return f"{self.user.username} - {self.status}"