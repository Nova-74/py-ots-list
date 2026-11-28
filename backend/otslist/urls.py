from django.urls import path

from directory import views
from directory.admin import site

urlpatterns = [
    path("admin/", site.urls),
    path("healthz", views.health),
    path("brand.svg", views.brand_asset),
    path("api/session", views.session),
    path("api/account/sign-up", views.sign_up),
    path("api/account/sign-in", views.sign_in),
    path("api/account/sign-out", views.sign_out),
    path("api/account/reset", views.reset_request),
    path("api/account/reset/confirm", views.reset_confirm),
    path("api/servers", views.directory),
    path("api/servers/submit", views.submit),
    path("api/servers/mine", views.mine),
    path("api/servers/traffic", views.record_traffic),
    path("api/servers/<int:listing>", views.detail),
    path("api/servers/by-listing/<slug:listing>", views.detail),
    path("api/servers/<int:server_id>/history", views.history),
    path("api/servers/<int:server_id>/manage", views.manage),
    path("api/statistics", views.statistics),
    path("api/charts", views.charts),
    path("api/charts/movers", views.chart_movers),
    path("api/charts/popularity", views.chart_popularity),
    path("api/charts/reliability", views.chart_reliability),
    path("api/charts/checks/<int:server_id>", views.chart_checks),
    path("api/charts/discord", views.chart_discord),
    path("", views.shell),
    path("statistics", views.shell),
    path("charts", views.shell),
    path("servers/<slug:listing>", views.shell),
    path("account/<slug:action>", views.shell),
]
handler404 = views.missing
