from django.conf import settings
from django.http import HttpResponse
from django.utils.cache import patch_vary_headers


class DemoCors:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        origin = request.headers.get("Origin")
        allowed = origin in settings.CORS_ORIGINS
        if origin and not allowed:
            return HttpResponse(status=403)
        response = HttpResponse(status=204) if request.method == "OPTIONS" else self.get_response(request)
        patch_vary_headers(response, ("Origin",))
        if allowed:
            response["Access-Control-Allow-Origin"] = origin
            response["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
            response["Access-Control-Allow-Headers"] = "Content-Type"
        return response
