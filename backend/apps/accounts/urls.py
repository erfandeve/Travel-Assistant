from django.urls import path

from . import views

urlpatterns = [
    path("options/", views.AuthOptionsView.as_view(), name="auth-options"),
    path("register/", views.RegisterView.as_view(), name="auth-register"),
    path("login/", views.LoginView.as_view(), name="auth-login"),
    path("refresh/", views.RefreshView.as_view(), name="auth-refresh"),
    path("logout/", views.LogoutView.as_view(), name="auth-logout"),
    path("me/", views.MeView.as_view(), name="auth-me"),
    path("become-business/", views.BecomeBusinessOwnerView.as_view(), name="auth-become-business"),
    path("change-password/", views.ChangePasswordView.as_view(), name="auth-change-password"),
    path("otp/request/", views.OTPRequestView.as_view(), name="auth-otp-request"),
    path("otp/verify/", views.OTPVerifyView.as_view(), name="auth-otp-verify"),
]
