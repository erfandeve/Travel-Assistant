from django.contrib.auth import authenticate, get_user_model, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework import serializers
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.tokens import RefreshToken

from .identifiers import normalize_email, normalize_phone, parse_identifier
from .models import Role
from .tokens import ensure_not_revoked, revoke_refresh, tokens_for_user

User = get_user_model()

MAX_AVATAR_BYTES = 3 * 1024 * 1024


def _django_errors_to_drf(exc: DjangoValidationError) -> serializers.ValidationError:
    return serializers.ValidationError(list(exc.messages))


class UserSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "phone", "username", "name", "avatar", "role", "date_joined"]
        read_only_fields = ["id", "username", "role", "date_joined"]


class ProfileUpdateSerializer(serializers.ModelSerializer):
    email = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    phone = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    name = serializers.CharField(required=False, max_length=120, allow_blank=True)

    class Meta:
        model = User
        fields = ["email", "phone", "name", "avatar"]

    def validate_email(self, value):
        if not value:
            return None
        email = self._normalize(normalize_email, value)
        if User.objects.filter(email=email).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError("این ایمیل قبلاً ثبت شده است.")
        return email

    def validate_phone(self, value):
        if not value:
            return None
        phone = self._normalize(normalize_phone, value)
        if User.objects.filter(phone=phone).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError("این شماره موبایل قبلاً ثبت شده است.")
        return phone

    def validate_avatar(self, value):
        if value and value.size > MAX_AVATAR_BYTES:
            raise serializers.ValidationError("حجم تصویر آواتار باید کمتر از ۳ مگابایت باشد.")
        return value

    def validate(self, attrs):
        email = attrs.get("email", self.instance.email)
        phone = attrs.get("phone", self.instance.phone)
        if not email and not phone and not self.instance.username:
            raise serializers.ValidationError("حداقل یکی از ایمیل یا موبایل باید ثبت شده باشد.")
        return attrs

    @staticmethod
    def _normalize(fn, value):
        try:
            return fn(value)
        except DjangoValidationError as exc:
            raise _django_errors_to_drf(exc) from exc


class RegisterSerializer(serializers.Serializer):
    identifier = serializers.CharField(
        max_length=254, help_text="ایمیل یا شماره موبایل", write_only=True
    )
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    name = serializers.CharField(max_length=120, required=False, allow_blank=True)
    role = serializers.ChoiceField(
        choices=[Role.USER, Role.BUSINESS_OWNER], default=Role.USER, required=False
    )

    def validate_identifier(self, value):
        try:
            kind, normalized = parse_identifier(value)
        except DjangoValidationError as exc:
            raise _django_errors_to_drf(exc) from exc
        if kind == "username":
            # Sign-up needs a recoverable identifier.
            raise serializers.ValidationError("برای ثبت‌نام ایمیل یا شماره موبایل وارد کنید.")
        if User.objects.filter(**{kind: normalized}).exists():
            label = "ایمیل" if kind == "email" else "شماره موبایل"
            raise serializers.ValidationError(
                f"با این {label} قبلاً حساب ساخته شده است. وارد شوید."
            )
        self._kind = kind
        return normalized

    def validate(self, attrs):
        kind = getattr(self, "_kind", "email")
        candidate = User(**{kind: attrs["identifier"]}, name=attrs.get("name", ""))
        try:
            password_validation.validate_password(attrs["password"], candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)}) from exc
        attrs["kind"] = kind
        return attrs

    def create(self, validated_data):
        kind = validated_data.pop("kind")
        identifier = validated_data.pop("identifier")
        return User.objects.create_user(
            **{kind: identifier},
            password=validated_data["password"],
            name=validated_data.get("name", ""),
            role=validated_data.get("role", Role.USER),
        )


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254, write_only=True)
    password = serializers.CharField(write_only=True, max_length=128)

    def validate(self, attrs):
        user = authenticate(
            request=self.context.get("request"),
            username=attrs["identifier"],
            password=attrs["password"],
        )
        if user is None:
            raise serializers.ValidationError(
                "ایمیل/موبایل یا رمز عبور اشتباه است.", code="invalid_credentials"
            )
        if jwt_settings.UPDATE_LAST_LOGIN:
            user.last_login = timezone.now()
            user.save(update_fields=["last_login"])
        attrs["user"] = user
        return attrs

    def to_representation(self, instance):
        user = self.validated_data["user"]
        return {"user": UserSerializer(user, context=self.context).data, **tokens_for_user(user)}


class RoleAwareRefreshSerializer(serializers.Serializer):
    """Rotate a refresh token; re-read the user so claims and is_active stay current."""

    refresh = serializers.CharField()
    access = serializers.CharField(read_only=True)

    def validate(self, attrs):
        try:
            refresh = RefreshToken(attrs["refresh"])
        except TokenError as exc:
            raise InvalidToken(str(exc)) from exc
        ensure_not_revoked(refresh)
        user_id = refresh.payload.get(jwt_settings.USER_ID_CLAIM)
        user = User.objects.filter(pk=user_id).first() if user_id else None
        if user is None or not user.is_active:
            raise InvalidToken("User is inactive or missing.")
        if user.tokens_valid_after and refresh.payload.get("iat", 0) < int(
            user.tokens_valid_after.timestamp()
        ):
            raise InvalidToken("Token issued before the last password change.")
        revoke_refresh(refresh, reason="rotated")
        return tokens_for_user(user)


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("رمز عبور فعلی اشتباه است.")
        return value

    def validate_new_password(self, value):
        try:
            password_validation.validate_password(value, self.context["request"].user)
        except DjangoValidationError as exc:
            raise _django_errors_to_drf(exc) from exc
        return value


class OTPRequestSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254)


class OTPVerifySerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254)
    code = serializers.CharField(max_length=8)
