from django.db import models

class Facility(models.Model):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    opening_time = models.TimeField(null=True, blank=True)
    closing_time = models.TimeField(null=True, blank=True)

    class Meta:
        verbose_name_plural = "Facilities"
    
    def __str__(self):
        return self.name

class Room(models.Model):
    facility = models.ForeignKey(Facility, on_delete=models.CASCADE, related_name="rooms")
    name = models.CharField(max_length=100)
    capacity = models.PositiveIntegerField(default=1)
    requires_booking = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.facility.name} - {self.name}"

class Entrance(models.Model):
    facility = models.ForeignKey(Facility, on_delete=models.CASCADE, related_name="entrances")
    room = models.ForeignKey(Room, null=True, blank=True, on_delete=models.SET_NULL)
    name = models.CharField(max_length=100)

class DoorController(models.Model):
    entrance = models.OneToOneField(Entrance, on_delete=models.CASCADE, related_name="controller")
    controller_id = models.CharField(max_length=100, unique=True)
    is_active= models.BooleanField(default=True)
    registered_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.controller_id
