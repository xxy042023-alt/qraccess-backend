from django.contrib import admin
from .models import AccessPermission, AccessEvent

admin.site.register(AccessPermission)
admin.site.register(AccessEvent)
