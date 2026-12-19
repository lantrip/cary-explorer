"""Submission routes."""

from django.urls import path

from . import views

urlpatterns = [
    path("api/submissions", views.SubmitView.as_view()),
    path("api/admin/submissions", views.AdminListView.as_view()),
    path("api/admin/submissions/<uuid:pk>", views.AdminDetailView.as_view()),
    path("api/admin/submissions/<uuid:pk>/<slug:action>", views.AdminActionView.as_view()),
]
