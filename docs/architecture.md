# Architecture & key decisions

## Overview

```
Browser ──► Next.js (BFF) ──► Django REST API ──► MongoDB
             │  httpOnly JWT cookies          └──► OpenAI (server-side only)
             └─ /api/backend/* proxy (incl. SSE streaming)
```

## Backend

- **Django 6.1 + `django-mongodb-backend` 6.1** — MongoDB is the only database. The ORM,
  auth, admin and migrations work normally. Every model uses `ObjectIdAutoField`; contrib apps
  (`admin`, `auth`, `contenttypes`) use the AppConfigs in `config/mongo_apps.py`, and their
  migrations are regenerated into `mongo_migrations/` (see `MIGRATION_MODULES`).
- **Custom user** (`apps.accounts.User`): login by email *or* Iranian mobile (normalised to
  `09xxxxxxxxx`, Persian digits accepted). Both fields are unique but nullable — the backend
  builds partial unique indexes, so many phone-only users can exist.
- **Roles**: `user`, `business_owner`, `admin`. Admin role implies `is_staff` so the Django admin
  fallback works. Self-registration can only pick `user` or `business_owner`.
- **JWT** (`djangorestframework-simplejwt`): short-lived access + rotating refresh tokens.
  simplejwt's `token_blacklist` app hardcodes integer PKs (incompatible with MongoDB), so revocation
  is implemented with `accounts.RevokedToken`. A refresh token revoked by *rotation* is accepted
  for `JWT_REFRESH_REUSE_GRACE_SECONDS` to avoid logging users out on parallel refreshes; a token
  revoked by *logout* is never accepted again. Role/name claims are refreshed from the DB on every
  refresh; they are UI hints only — permissions always re-read the user.
- **Errors**: `apps.core.exceptions.persian_exception_handler` returns
  `{"detail", "code", "errors"}` with Persian messages everywhere.
- **Storage**: `apps.core.storage.get_default_storage_class` builds the default storage from
  `STORAGE_BACKEND` (`local` now; `s3` hook ready for django-storages).
- **OTP**: `apps.accounts.otp.OTPProvider` interface + disabled provider; endpoints exist and
  return 501 until a provider is configured.

## Frontend

- **Next.js 16 App Router** with Cache Components. RTL (`dir="rtl"`, `lang="fa"`), Vazirmatn via
  `next/font`, shadcn/ui initialised with `rtl: true` (logical `ms-/me-/ps-/pe-` classes).
- **Design tokens** live only in `src/app/globals.css` (`:root` / `.dark`): Persian turquoise
  primary, saffron accent, warm paper background, soft shadows (`shadow-soft`, `shadow-lift`).
- **Auth (BFF pattern)**: `/api/auth/{login,register,logout,session}` route handlers talk to Django
  and store tokens in httpOnly cookies. Client code calls `/api/backend/<path>`, a same-origin proxy
  that attaches the access token, refreshes it when needed and streams responses (SSE-ready).
  JavaScript never sees a token.
- **Route gating**: `src/proxy.ts` (Next 16's replacement for middleware) redirects guests and
  wrong roles for UX; Django enforces real authorization.
- **Locale helpers**: `src/lib/format.ts` — Persian digits, Toman formatting, Jalali dates via
  `Intl` (`fa-IR-u-ca-persian`, Asia/Tehran).
