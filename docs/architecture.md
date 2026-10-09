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

## Data layer (phase 2)

### Models (`apps/places`)

| Model | Notes |
| --- | --- |
| `Province`, `City` | 31 provinces + main cities seeded; English slugs, Persian names, city coordinates |
| `Category` | Hierarchical (`parent`), `kind` (food / entertainment / nature / culture / shopping / lodging) drives budget splitting later |
| `Tag` | `cuisine` / `feature` / `vibe`; places store tag **slugs** in an `ArrayField` (indexed) |
| `Place` | Core entity. `status` (pending/approved/rejected/suspended) — only `approved` is public/AI-visible. Denormalised `rank_score` for DB-side sorting |
| `PlaceImage`, `MenuItem`, `Activity` | Children of a place; images get WebP thumbnails |
| `Review` | One per user/place; updates `user_rating_avg/count` and `rank_score` via signals |
| `SavedItem` | A user's saved place, or a frozen itinerary block from a chat answer |
| `core.SiteSettings` | Singleton: ranking weights (editable by admins) |

MongoDB-specific indexes live in `places/migrations/0002_geo_and_text_indexes.py`:
a `2dsphere` index on the GeoJSON `location` (mirrored from lat/lng on save — avoids requiring
GDAL/GEOS for `django.contrib.gis`) and weighted `$text` indexes (`default_language: none`, since
MongoDB has no Persian stemmer).

### Ranking (`apps/places/ranking.py`)

```
score = (w_admin·admin/10 + w_user·user_norm + w_featured·featured) / (w_admin + w_user + w_featured)
user_norm = (bayesian_avg − 1) / 4,  bayesian_avg = (m·C + avg·n) / (C + n)
```

Defaults 0.6 / 0.3 / 0.1 with prior `m=3.5`, `C=5` (all in `SiteSettings`). Bayesian smoothing
keeps a single 5★ review from outranking many 4.6★ ones. `rank_score` is recomputed on save, on
review changes, and for every place when the weights change.

### Search (`apps/places/search.py`)

`PlaceFilters` + `search_places()` — shared by the REST API and (phase 3) the AI tools. City /
province / category / tag accept slugs **or** Persian names (Arabic ی/ک normalised). Category
filters include descendants. Free-text `q` combines the Mongo text index, name substring and tag
names. `open_at` filtering runs in Python on a bounded candidate set (hours are JSON).

### Images (`apps/core/images.py`)

Every upload is verified with Pillow, EXIF-rotated, downscaled to ≤1920px and re-encoded to WebP
(strips metadata, neutralises malformed files). `ThumbnailMixin` regenerates thumbnails when the
source changes and old files are removed on replace/delete.

### API map (`/api/v1/`)

| Endpoint | Access |
| --- | --- |
| `provinces/`, `cities/?province=&has_places=1`, `categories/`, `tags/` | read: public · write: admin |
| `places/?city=&category=&tags=&max_cost=&open_now=&q=&ordering=` | public (approved only) |
| `places/{slug}/`, `…/menu/`, `…/activities/`, `…/reviews/` | public · reviews POST: logged-in |
| `manage/places/` (+ `images/`, `menu-items/`, `activities/`) | business owner (own places) · admin (all) |
| `manage/places/{id}/approve|reject|suspend|feature|score/` | admin |
| `admin/users/`, `admin/settings/` | admin |
| `saved/` | owner of the saved items |
