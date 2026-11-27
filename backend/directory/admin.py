from django.contrib import admin
from django.http import HttpResponse

from .models import Server
from .services import ApiError, charge
from .views import ip


class DirectoryAdminSite(admin.AdminSite):
    site_header = "OTS List administration"

    def login(self, request, extra_context=None):
        if request.method == "POST":
            try:
                charge((f"staff-login:{ip(request)}", 900, 10))
            except ApiError:
                return HttpResponse("Too many login attempts.", status=429)
        return super().login(request, extra_context)


site = DirectoryAdminSite(name="admin")


@admin.register(Server, site=site)
class ServerAdmin(admin.ModelAdmin):
    list_display = ("name", "host", "port", "online", "hidden", "blocked", "last_checked")
    list_filter = ("hidden", "blocked", "online")
    search_fields = ("name", "host")
    readonly_fields = tuple(
        field.name for field in Server._meta.fields if field.name not in {"hidden", "blocked"}
    )

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
