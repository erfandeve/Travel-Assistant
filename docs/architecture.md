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
- **Design tokens** live only in `src/app/globals.css` (`:root` / `.dark`): violet-blue primary
  and a sunrise-orange → magenta → violet → blue brand gradient (from the Jaajoo logo), saffron
  accent, warm paper background, soft shadows (`shadow-soft`, `shadow-lift`).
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

## AI core (phase 3, `apps/chat`)

### Model choice
Defaults (all overridable via env and, at runtime, by admins in `SiteSettings`):

| Purpose | Model | Why |
| --- | --- | --- |
| Chat answers | `gpt-6.1-sol`, `reasoning.effort=low` | OpenAI's balanced model; ~5× cheaper than the flagship `gpt-6-astra`, fast enough for chat |
| Conversation summaries | `gpt-6-luna` | Cheapest model; summaries are simple |

Measured on the seed data: a "burgers in Tehran" answer ≈ 16 s / $0.017; a full 3-day Gorgan
itinerary (14 tool calls) ≈ 54 s / $0.058. `temperature` is only sent when configured; if a model
rejects it, the gateway retries without it automatically.

### Flow of one turn (`ai/orchestrator.py`)

```
user msg ─► instructions (versioned prompt + live context) + history (summary + last N)
          ─► Responses API (stream, tools, strict json_schema reply, store=false)
               ├─ function calls ─► tools (DB, approved places only) ─► function_call_output ─┐
               │                                                                              │
               └─ final JSON {text, blocks, suggestions, intent} ◄────── up to N rounds ─────┘
          ─► server validation & hydration (hydrate.py) ─► SSE block events ─► persist
```

* **Tools** (`ai/tools.py`): `search_places`, `get_place_details`, `get_menu`, `get_activities`,
  `list_cities_with_data`. Strict schemas with live enums for category/tag slugs.
* **Structured output** (`ai/schemas.py`): `AssistantReply` (Pydantic → strict JSON schema).
  The model only references IDs; it never sends names, photos or prices to the user.
* **Re-validation** (`ai/hydrate.py`): every `place_id` must exist and be approved; menu items and
  activities must belong to that place; all prices come from the DB; itinerary totals, per-category
  spend, targets (budget split) and remaining budget are recomputed server-side (`ai/budget.py`);
  over-budget plans get a warning notice; places likely closed at the scheduled time get a warning.
  Every inconsistency is stored in `Message.validation_issues` for admin review.
* **Streaming text**: the reply's `text` field comes first in the schema; `ai/json_stream.py`
  decodes it incrementally from the JSON deltas, so users read the answer while blocks generate.
* **Limits**: per-user throttle (`THROTTLE_CHAT`), daily message cap, one active stream per user,
  `max_output_tokens` per call, total token cap per request, tool-round cap (last round forces an
  answer with `tool_choice=none`), message length cap.
* **Memory**: last `CHAT_HISTORY_MESSAGES` messages verbatim (assistant messages include a compact
  digest of shown places with their IDs so follow-ups like "show me the second one's menu" work) +
  a rolling summary written by the summary model once older messages fall out of the window.
* **Privacy**: `store=false` (reasoning state is carried with `reasoning.encrypted_content`); the
  API key lives only in backend env; HTTP client loggers are silenced.

### SSE protocol — `POST /api/v1/chat/stream/`

Body: `{content, conversation_id?}` or `{conversation_id, regenerate_message_id}`.

| Event | Data |
| --- | --- |
| `meta` | `{conversation_id, title, user_message_id, assistant_message_id}` |
| `status` | `{stage: "tool" \| "thinking", tool?, label}` — Persian progress text |
| `delta` | `{text}` — append to the answer |
| `block` | `{index, block}` — hydrated UI block (`place_list`, `place_detail`, `menu`, `itinerary`, `notice`) |
| `suggestions` | `{items: string[]}` |
| `done` | `{status: "complete" \| "stopped", message_id, usage?}` |
| `error` | `{code, message, retry_after?}` — `message` is user-facing Persian |

Pre-stream failures return JSON with an HTTP status: 400 validation, 401, 404 foreign
conversation, 409 another stream running, 429 throttled/daily cap, 503 AI not configured.
Closing the connection (stop button) aborts the upstream OpenAI stream and saves the partial
answer as `stopped`. Under ASGI the turn runs in a worker thread bridged to an async generator
(Django would otherwise buffer a sync stream); 15 s heartbeats keep proxies from timing out.

Other endpoints: `GET/PATCH/DELETE /api/v1/chat/conversations/` (`?q=` search, pinned first),
`GET /api/v1/chat/suggestions/` (starter prompts based on cities with data).

## Chat UI (phase 4, `frontend/src/components/chat`)

* **Route**: `app/(chat)/chat/[[...id]]` serves both `/chat` and `/chat/<id>`. The server
  component awaits `params` and passes `routeId` to `<ChatView>`; no client component depends on
  runtime URL hooks for the fallback param.
* **State**: `ChatProvider` (in the `(chat)` layout, so it survives navigations) is a reducer-based
  state machine: optimistic user message → streaming assistant message updated by SSE events
  (`meta` swaps temp ids for server ids, `status` shows Persian tool progress, `delta` appends text,
  `block`/`suggestions` attach UI). When the first message creates a conversation the URL becomes
  `/chat/<id>` via `history.replaceState` (officially integrated with the Next router) so the
  stream is never interrupted. Messages loaded from history are never "live": an unfinished one is
  shown as interrupted, and the backend marks answers stuck in `streaming` for >10 min as
  `error/interrupted`.
* **Stop / retry / regenerate**: stop aborts the fetch (backend saves partial text as `stopped`);
  retry regenerates server-saved failures or resends pre-stream failures; only the last answer
  can be regenerated.
* **Scrolling**: `useStickToBottom` keeps the view pinned only while the user is at the bottom
  (ResizeObserver + wheel/touch intent), with a "jump to latest" button otherwise.
* **Blocks** (`components/blocks`): `place_list` image cards (rank, featured/sample badges, rating,
  cost/person, open-now, signature dish, menu/details/map/save actions), `place_detail`, `menu`,
  `itinerary` (day tabs, RTL timeline, sticky budget summary with split targets, save/share/print)
  and `notice`. Clicking any place opens `PlaceSheetProvider`'s side panel — the user never leaves
  the chat.
* **Sidebar**: grouped by Tehran-local date (pinned / today / yesterday / 7 / 30 days / older),
  debounced search, inline rename, pin, delete with confirmation; a Sheet on mobile.
* **Testing note**: React 19 reveals streamed Suspense content on the next animation frame. In a
  *hidden* browser tab (e.g. automated preview panes) `requestAnimationFrame` doesn't fire, so the
  chat can look stuck on its skeleton until the tab is shown — this is not an app bug.

## Business owners (phase 5)

* **Wizard** `/business/register` (8 steps: account, basics, location, contact, hours, photos,
  menu/activities, review). One react-hook-form + Zod schema (`components/business/schema.ts`);
  "next" validates only the current step's fields. Text fields and menu/activity drafts persist in
  `localStorage` (photos can't be persisted — the UI says so). The wizard renders client-only so the
  draft can be read with lazy state initialisers without hydration mismatches.
* **Account step**: guests create a `business_owner` account inline; logged-in regular users are
  upgraded via `POST /api/auth/become-business` (BFF route → `/auth/become-business/`, which returns
  fresh tokens carrying the new role claim).
* **Submit** creates the place as JSON (status `pending`), then uploads logo/cover, gallery, menu
  items and activities with a visible progress bar. If something fails after the place exists, the
  user is sent to the editor to finish instead of creating a duplicate.
* **Map picker**: Leaflet + OpenStreetMap tiles (no API key), CSS pin, click/drag/geolocate,
  centred on the selected city's coordinates.
* **Dashboard** `/business/dashboard`: own places with status badge, rejection/suspension reason,
  admin notes and stats (AI recommendations, rating, saves, reviews). **Editor**
  `/business/places/[id]`: tabbed editing that reuses the wizard's field components; photos, menu
  and activities save live; editing a rejected place resubmits it for review; delete with confirm.

## Admin panel (phase 6, `/admin`, admin role only)

| Page | What it does |
| --- | --- |
| `/admin` | Stat tiles (pending, active places, users, messages, tokens, estimated cost, failed answers) and per-day bar charts (messages, tokens, cost) aggregated in MongoDB by Tehran date (`GET /admin/stats/?days=`) |
| `/admin/queue` | Pending places, oldest last; one-click approve, reject with a required reason |
| `/admin/places`, `/new`, `/[id]` | Filterable table (search, status, city, category); admin create (approved, ownerless); full editor reused from the business dashboard plus a moderation panel (approve/reject/suspend, featured, admin-score slider, note to owner) |
| `/admin/users` | Search/filter, change role, deactivate (not yourself) |
| `/admin/taxonomy`, `/admin/geo` | Category tree, tags, provinces and cities CRUD. Deleting rows that places depend on returns a Persian 400; in-use tag slugs can't be deleted or renamed (places store slugs) |
| `/admin/conversations` | Read-only review with tool calls, server validation issues, intent, tokens, cost and latency per answer; filter to conversations with errors |
| `/admin/settings` | Ranking weights (recomputes all rank scores), AI model/limits overrides showing effective values and whether the API key is configured, versioned system prompt editor (append-only history, activate any version, revert to the bundled default) |

Charts follow single-series rules: one hue, no legend, recessive baseline, rounded data ends,
per-bar hover/focus tooltip and a screen-reader table; RTL time runs right → left.

## Public pages & polish (phase 7)

* **SEO pages** are server components that read public data through `lib/server/public-api.ts`
  (`"use cache"` + `cacheLife`/`cacheTag`, 6 s timeout and empty fallbacks so builds never depend
  on the backend). `/places/[slug]` emits `generateMetadata` (title, description, canonical, OG
  image), schema.org JSON-LD (`Restaurant` / `CafeOrCoffeeShop` / `LocalBusiness` with geo and
  aggregate rating) and `noindex` for sample places; `/city/[slug]` filters by root category via the
  URL. `sitemap.ts` lists cities and non-sample places; `robots.ts` hides private areas.
* **PlaceCard** opens the in-chat side sheet when a `PlaceSheetProvider` is present and renders
  real links otherwise (home, city and saved pages), so the same component serves both.
* **Account**: `/saved` (places + expandable saved itineraries) and `/profile` (name, email, phone,
  avatar, password). Changing the password sets `User.tokens_valid_after`, which invalidates every
  older refresh token (other devices are signed out) while the BFF swaps in fresh cookies.
* **Errors**: per-segment `error.tsx` for the site, chat and admin areas keep their layouts usable;
  not-found pages for unknown cities/places (streamed not-found responses carry `noindex`).
