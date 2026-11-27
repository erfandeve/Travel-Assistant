<div align="center">

<img src="frontend/public/brand/jaajoo-logo.png" alt="Jaajoo logo" width="140" />

# Jaajoo (جاجو) — AI Travel & Place-Discovery Assistant

**Find your next place.** A Persian (RTL), ChatGPT-style assistant that recommends cafés,
restaurants, escape rooms, hotels and attractions across Iranian cities and builds day-by-day
trip plans within your budget, using **only real, verified places from its own database**.

[![CI](https://github.com/erfandeve/Travel-Assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/erfandeve/Travel-Assistant/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=fff)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=fff)
![Django](https://img.shields.io/badge/Django-6.1-092E20?logo=django)
![MongoDB](https://img.shields.io/badge/MongoDB-8-47A248?logo=mongodb&logoColor=fff)
![OpenAI](https://img.shields.io/badge/OpenAI-Responses_API-412991?logo=openai)

[Features](#features) · [Screenshots](#screenshots) · [Architecture](#architecture) ·
[Getting started](#getting-started) · [Deployment](#deployment) · [فارسی](docs/README.fa.md)

</div>

---

## Why this project

General-purpose chatbots invent places, prices and opening hours. Jaajoo is built the other way
around: businesses register their venues, admins verify them, and the AI may **only** recommend
what exists in the database. Every place, menu item and price in an answer is re-validated on the
server before it reaches the user, and trip budgets are recomputed server-side instead of trusting
the model's arithmetic.

> The UI and content are Persian (right-to-left). The code, docs and commit history are in English.

## Features

**For travellers**
- 💬 **Conversational assistant** (`/chat`) with live token streaming (SSE), Persian tool-progress
  updates ("searching cafés in Tehran…"), stop / retry / regenerate, and searchable, pinnable
  conversation history.
- 🗺️ **Rich answer blocks**: image cards for places (rating, cost per person, open-now, signature
  dish), menus, and **day-by-day itineraries** with a timeline and a budget summary computed on the
  server.
- 🔖 Save places and whole itineraries, and open any place in a side sheet without leaving the chat.

**For business owners**
- 🧭 An **8-step onboarding wizard** (account → details → map location → contact → opening hours →
  photos → menu/products → review) with a local draft, client-side image checks and Persian
  validation.
- 📋 A dashboard to edit everything later. Menus take an **online-menu link or QR code first**, then
  up to **7 signature items**; shops get up to **10 featured products**; entertainment and lodging
  venues have no item limit. Limits are enforced on both client and server.

**For admins** (`/admin`)
- 📊 Usage and **AI cost dashboard**, moderation queue (approve / reject / suspend with notes),
  places, users and roles, categories and tags, provinces and cities, a contact-message inbox.
- 🧠 Conversation review with validation issues flagged, runtime model settings, and a
  **versioned system prompt** that can be rolled back.

**SEO & content**
- 🔎 Programmatic landing pages for every **city × category** with content, such as
  `/city/tehran/cafe` ("کافه در تهران") or `/city/tehran/escape-room`. Each has breadcrumbs,
  `ItemList` + `FAQPage` JSON-LD with answers generated from real data, related-category links,
  and pagination.
- 🏷️ Place pages with `LocalBusiness`-style JSON-LD and Open Graph images; About, FAQ, Contact,
  Terms and Privacy pages; a dynamic `sitemap.xml` and `robots.txt`. Sample data is `noindex` and
  kept out of the sitemap, so thin pages never get indexed.

## Screenshots

| Home | City |
| --- | --- |
| ![Home page](docs/screenshots/home.webp) | ![City page](docs/screenshots/city.webp) |
| **"Restaurants in Tehran" landing page** | **Place page** |
| ![Landing page](docs/screenshots/landing.webp) | ![Place page](docs/screenshots/place.webp) |
| **Business onboarding wizard** | **Sign in** |
| ![Business wizard](docs/screenshots/business.webp) | ![Login](docs/screenshots/login.webp) |

<p align="center"><img src="docs/screenshots/mobile.webp" alt="Mobile home page" width="260" /></p>

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | **Next.js 16** (App Router, Cache Components, Partial Prerendering, `proxy.ts`), **React 19**, **TypeScript** (strict) |
| UI | **Tailwind CSS 4** design tokens, **shadcn/ui** (Radix) in RTL mode, Vazirmatn font, lucide icons, light/dark themes |
| Forms & data | React Hook Form + **Zod 4**, **TanStack Query 5**, Leaflet maps (OpenStreetMap) |
| Backend | **Django 6.1**, **Django REST Framework**, drf-spectacular (OpenAPI / Swagger) |
| Database | **MongoDB 8** through the official `django-mongodb-backend` (ORM, migrations, admin), `2dsphere` geo index, weighted text index |
| Auth | JWT (simplejwt) with rotating refresh tokens and custom revocation, stored in **httpOnly cookies** behind a Next.js BFF |
| AI | **OpenAI Responses API**: tool calling, strict JSON-schema structured output, streaming, `store=false` |
| Media | Pillow pipeline (verify → EXIF-rotate → downscale → WebP + thumbnails), local or S3-compatible storage |
| Quality | pytest (173 tests), Vitest, Ruff, Black, ESLint, Prettier, GitHub Actions CI |
| Infra | Docker Compose (Mongo, backend, frontend, mongo-express), Vercel-ready frontend |

## Architecture

```mermaid
flowchart LR
    B[Browser] -->|pages, RSC| N[Next.js 16<br/>BFF + SSR/PPR]
    B -->|/api/backend/*<br/>same-origin, SSE| N
    N -->|JWT from httpOnly cookie| D[Django REST API]
    D --> M[(MongoDB)]
    D -->|tools, structured output| O[OpenAI Responses API]
    O -.->|function calls| D
```

### One chat turn

```mermaid
sequenceDiagram
    participant U as User
    participant N as Next.js proxy
    participant D as Django orchestrator
    participant O as OpenAI
    participant DB as MongoDB
    U->>N: POST /api/backend/chat/stream
    N->>D: forward (access token attached, refreshed if needed)
    D->>O: instructions + history + tools (stream)
    loop up to N tool rounds
        O-->>D: function call (search_places, get_menu, …)
        D->>DB: query approved places only
        D-->>O: function output
    end
    O-->>D: streamed JSON {text, blocks, suggestions}
    D->>D: validate IDs, hydrate prices from DB,<br/>recompute itinerary budget
    D-->>U: SSE: meta · status · delta · block · done
```

### Engineering highlights

- **Grounded AI, not prompt-only guardrails.** The model returns IDs inside a strict JSON schema
  and never sends names, photos or prices itself. The server checks that every `place_id` exists
  and is approved and that menu items belong to that place. It then fills in real prices,
  recomputes itinerary totals and the per-category budget split, and stores any inconsistency for
  admin review.
- **Streaming that feels instant.** The answer text is the first field of the structured output.
  A small incremental JSON decoder streams it to the user while the richer blocks are still being
  generated. Under ASGI, the synchronous turn runs in a worker thread bridged to an async
  generator, with heartbeats so proxies don't time out.
- **Tokens never touch JavaScript.** A backend-for-frontend layer in Next.js keeps JWTs in
  httpOnly cookies and proxies `/api/backend/*` (including SSE). It refreshes access tokens
  transparently, and a short grace window keeps parallel refreshes from logging users out.
  Password changes invalidate every outstanding refresh token.
- **MongoDB with the Django ORM.** It runs on the official backend with `ObjectId` primary keys.
  simplejwt's blacklist assumes integer keys, so token revocation is replaced with a custom
  model. Geo and weighted text indexes are created in migrations.
- **Fair ranking.** `rank_score` blends the admin score, a **Bayesian-smoothed** user rating (so
  one 5★ review can't beat fifty 4.6★ ones) and a featured flag. The weights are editable at
  runtime.
- **Cost and abuse controls.** Per-user throttles, a daily message cap, one active stream per
  user, caps on output tokens, total tokens per request and tool rounds, a honeypot and rate
  limit on the contact form, and a per-model pricing table for the admin cost dashboard.
- **RTL done properly.** Logical spacing utilities everywhere, with physical sides only for
  embedded LTR inputs such as prices and passwords. Persian digits, Toman formatting and Jalali
  dates come from `Intl`.

More detail: [docs/architecture.md](docs/architecture.md).

## Project structure

```
backend/                 Django 6.1 + DRF (MongoDB only)
  apps/accounts/         custom user (email / Iranian mobile / username), roles, JWT, revocation
  apps/places/           provinces, cities, categories, tags, places, menus, reviews, search, ranking, SEO data
  apps/chat/             AI orchestrator, tools, schemas, hydration & budget validation, SSE
  apps/core/             site settings, image pipeline, storage, contact messages, Persian errors
frontend/                Next.js 16 + TypeScript
  src/app/               routes: (site), (chat), (auth), admin, api/ (BFF)
  src/components/        chat, blocks, business wizard/editor, admin, SEO, UI kit
  src/lib/               API clients, server-side cached fetchers, formatting, SEO helpers
docs/                    architecture notes, Persian README, screenshots
docker-compose.yml       mongo + backend + frontend (+ mongo-express in the dev profile)
```

## Getting started

### Prerequisites

- **Docker + Docker Compose**, *or* Python 3.13+, Node.js 22+ and MongoDB 8
- An OpenAI API key (only needed for the chat; every other page works without it)

### With Docker

```bash
cp backend/.env.example backend/.env       # set DJANGO_SECRET_KEY and OPENAI_API_KEY
docker compose --profile dev up --build
docker compose exec backend python manage.py create_admin --username admin
docker compose exec backend python manage.py seed   # provinces, cities, categories, sample places
```

| Service | URL |
| --- | --- |
| Website | http://localhost:3000 |
| Admin panel | http://localhost:3000/admin |
| API docs (Swagger) | http://localhost:8000/api/docs/ |
| Django admin (fallback) | http://localhost:8000/django-admin/ |
| mongo-express (dev profile) | http://localhost:8081 |

### Without Docker

```bash
# Backend
cd backend
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
python manage.py migrate
python manage.py create_admin --username admin
python manage.py seed
python manage.py runserver 8000

# Frontend (second terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

The `seed` command creates all 31 provinces, their main cities, a category tree and tags, plus 36
clearly labelled **sample places** in Tehran and Gorgan with generated artwork. Sample places are
`noindex` and stay out of the sitemap. Use `seed --no-samples` for a clean production database.

> **Note:** OpenAI rejects requests from Iranian IP addresses. Host the backend outside Iran, or
> point `OPENAI_BASE_URL` to a compatible gateway.

## Configuration

All configuration is read from environment variables. Full annotated lists are in
[`backend/.env.example`](backend/.env.example) and [`frontend/.env.example`](frontend/.env.example).

| Variable | Where | Purpose |
| --- | --- | --- |
| `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS` | backend | Django basics |
| `MONGODB_URI`, `MONGODB_DB_NAME` | backend | Database connection (works with MongoDB Atlas) |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `FRONTEND_URL` | backend | The frontend's public origin |
| `PUBLIC_BACKEND_URL` | backend | Public URL used to build media links |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL` | backend | AI provider (server-side only, never exposed) |
| `CHAT_DAILY_MESSAGE_LIMIT`, `THROTTLE_*` | backend | Abuse and cost limits |
| `NEXT_PUBLIC_SITE_URL` | frontend | Canonical URLs, sitemap, Open Graph |
| `BACKEND_INTERNAL_URL` | frontend | Where the Next.js server reaches Django |
| `NEXT_PUBLIC_MEDIA_ORIGIN` | frontend | Origin of uploaded images (for `next/image`) |
| `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_NAME_EN` | frontend | Brand name (defaults: جاجو / Jaajoo) |
| `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_INSTAGRAM`, `NEXT_PUBLIC_TELEGRAM` | frontend | Optional public contact channels |

## Deployment

### Frontend on Vercel

1. Import the repository in Vercel and set **Root Directory** to `frontend`. Vercel detects
   Next.js automatically; no `vercel.json` is needed.
2. Add the environment variables:

   | Variable | Example |
   | --- | --- |
   | `NEXT_PUBLIC_SITE_URL` | `https://jaajoo.vercel.app` (or your custom domain) |
   | `BACKEND_INTERNAL_URL` | `https://api.your-domain.com` |
   | `NEXT_PUBLIC_MEDIA_ORIGIN` | `https://api.your-domain.com` |
   | `NEXT_PUBLIC_APP_NAME` / `NEXT_PUBLIC_APP_NAME_EN` | `جاجو` / `Jaajoo` |

3. Deploy. The chat proxy route sets `maxDuration = 300` so long streamed answers aren't cut off.
   Auth cookies are `Secure` in production, which Vercel's HTTPS handles.

The frontend builds and renders without a reachable backend: public pages fall back to empty
data. Sign-in, chat and live listings need the API.

### Backend

Any container host works (Railway, Render, Fly.io or a VPS) with the provided
[`backend/Dockerfile`](backend/Dockerfile) and a MongoDB instance (for example MongoDB Atlas).
For production:

- Set `DJANGO_DEBUG=false` and a strong `DJANGO_SECRET_KEY`. Add the Vercel domain to
  `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` and `FRONTEND_URL`, and the API domain to
  `DJANGO_ALLOWED_HOSTS`.
- Run `python manage.py migrate`, `create_admin` and `seed --no-samples` once.
- Turn off response buffering for `/api/v1/chat/stream/` in your reverse proxy
  (`proxy_buffering off` in nginx) so answers stream live.
- With several workers, configure a shared cache such as Redis for throttling. For large uploads,
  use `STORAGE_BACKEND=s3` with a CDN.

## Testing & quality

```bash
# Backend: lint, format check, 173 tests (needs a running MongoDB)
cd backend && ruff check . && black --check . && pytest

# Frontend: lint, types, formatting, unit tests, production build
cd frontend && npm run lint && npm run typecheck && npm run format:check && npm test && npm run build
```

GitHub Actions runs both pipelines on every push and pull request, with a MongoDB service
container for the backend tests ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Roadmap

- [ ] OTP sign-in by SMS (the provider interface and endpoints already exist)
- [ ] Photo uploads and moderation for visitor reviews
- [ ] Map view with clustering on city pages
- [ ] More cities, and an English UI

## Author

Built by **[@erfandeve](https://github.com/erfandeve)**. Feedback and suggestions are welcome:
open an issue.

## License

No open-source license has been chosen yet; all rights reserved by the author. Please get in touch
before reusing the code.
