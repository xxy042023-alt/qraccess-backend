from django.contrib import admin
from .models import Facility, Room, Entrance, DoorController

admin.site.register(Facility)
admin.site.register(Room)
admin.site.register(Entrance)
admin.site.register(DoorController)
