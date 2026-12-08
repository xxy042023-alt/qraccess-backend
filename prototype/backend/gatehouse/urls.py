from django.urls import path

from access import views

urlpatterns = [
    path("api/state", views.state),
    path("api/action", views.action),
]
