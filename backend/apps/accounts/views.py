from contextlib import suppress

from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Role
from .otp import otp_enabled
from .serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    LogoutSerializer,
    OTPRequestSerializer,
    OTPVerifySerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    RoleAwareRefreshSerializer,
    UserSerializer,
)
from .tokens import revoke_refresh, tokens_for_user


class AuthThrottleMixin:
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class RegisterView(AuthThrottleMixin, generics.GenericAPIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    serializer_class = RegisterSerializer

    @extend_schema(responses={201: dict})
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        body = {"user": UserSerializer(user, context={"request": request}).data}
        body.update(tokens_for_user(user))
        return Response(body, status=status.HTTP_201_CREATED)


class LoginView(AuthThrottleMixin, generics.GenericAPIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    serializer_class = LoginSerializer

    @extend_schema(responses={200: dict})
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.data)


class RefreshView(AuthThrottleMixin, generics.GenericAPIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    serializer_class = RoleAwareRefreshSerializer

    def get_authenticate_header(self, request):
        # Keep invalid refresh tokens as 401 (not 403) even without authenticators.
        return 'Bearer realm="api"'

    @extend_schema(responses={200: dict})
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data)


class LogoutView(generics.GenericAPIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    serializer_class = LogoutSerializer

    @extend_schema(responses={205: None})
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # Already invalid/expired tokens are fine: logging out is idempotent.
        with suppress(TokenError):
            revoke_refresh(RefreshToken(serializer.validated_data["refresh"]))
        return Response(status=status.HTTP_205_RESET_CONTENT)


class MeView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        return self.request.user

    def get_serializer_class(self):
        return UserSerializer if self.request.method == "GET" else ProfileUpdateSerializer

    def update(self, request, *args, **kwargs):
        super().update(request, *args, **kwargs)
        return Response(UserSerializer(self.get_object(), context={"request": request}).data)


class ChangePasswordView(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ChangePasswordSerializer

    @extend_schema(responses={200: dict})
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        # Sign out every other device: older refresh tokens stop working.
        user.tokens_valid_after = timezone.now()
        user.save(update_fields=["password", "tokens_valid_after"])
        return Response(
            {"detail": "رمز عبور با موفقیت تغییر کرد.", **tokens_for_user(request.user)}
        )


class _OTPNotEnabledMixin(AuthThrottleMixin):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not otp_enabled():
            return Response(
                {"detail": "ورود با کد یک‌بارمصرف هنوز فعال نشده است.", "code": "otp_disabled"},
                status=status.HTTP_501_NOT_IMPLEMENTED,
            )
        return self.handle(serializer.validated_data)  # pragma: no cover

    def handle(self, data):  # pragma: no cover - implemented when OTP ships
        raise NotImplementedError


class OTPRequestView(_OTPNotEnabledMixin, generics.GenericAPIView):
    serializer_class = OTPRequestSerializer


class OTPVerifyView(_OTPNotEnabledMixin, generics.GenericAPIView):
    serializer_class = OTPVerifySerializer


class BecomeBusinessOwnerView(generics.GenericAPIView):
    """Lets a regular user start registering a business (role user → business_owner)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(request=None, responses={200: dict})
    def post(self, request):
        user = request.user
        if user.role == Role.USER:
            user.role = Role.BUSINESS_OWNER
            user.save(update_fields=["role"])
        body = {"user": UserSerializer(user, context={"request": request}).data}
        body.update(tokens_for_user(user))  # fresh tokens carry the new role claim
        return Response(body)


class AuthOptionsView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(responses={200: dict})
    def get(self, request):
        return Response({"password": True, "otp": otp_enabled()})
