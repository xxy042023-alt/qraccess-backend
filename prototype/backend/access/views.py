import json
from time import sleep

from django.core.exceptions import RequestDataTooBig
from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_POST

from .demo import DemoError, apply, locked_settings, snapshot
from .models import DemoSettings


def reply(data, status=200):
    response = JsonResponse(data, status=status)
    response["Cache-Control"] = "no-store"
    return response


@require_GET
@transaction.atomic
def state(request):
    settings = locked_settings()
    revision = request.GET.get("revision")
    if revision == str(settings.revision):
        return reply({"revision": settings.revision})
    return reply({"state": snapshot(settings)})


@require_POST
def action(request):
    if request.content_type != "application/json":
        return reply({"error": "JSON is required."}, status=415)
    try:
        payload = json.loads(request.body)
        if not isinstance(payload, dict) or not isinstance(payload.get("action"), str):
            raise DemoError("Choose an action.")
        name, data = payload["action"], payload.get("input", {})
        if not isinstance(data, dict):
            raise DemoError("Input must be a JSON object.")
        if name == "scan" and data.get("scenario") == "timeout":
            sleep(DemoSettings.objects.get(pk=1).timeout)
        return reply(apply(name, data))
    except (DemoError, UnicodeError, json.JSONDecodeError, RequestDataTooBig) as error:
        return reply({"error": str(error)}, status=400)
