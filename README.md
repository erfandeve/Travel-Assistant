<div align="center">

<img src="frontend/public/brand/jaajoo-logo.png" alt="Jaajoo-Logo" width="140" />

# Jaajoo (جاجو): KI-Assistent für Reisen und Ortssuche

**Find your next place.** Ein persischsprachiger (RTL) Chat-Assistent im Stil von ChatGPT. Er
empfiehlt Cafés, Restaurants, Escape Rooms, Hotels und Sehenswürdigkeiten in iranischen Städten und
erstellt Reisepläne Tag für Tag im Rahmen des eigenen Budgets, **ausschließlich auf Basis echter,
geprüfter Orte aus der eigenen Datenbank**.

[![CI](https://github.com/erfandeve/Travel-Assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/erfandeve/Travel-Assistant/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=fff)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=fff)
![Django](https://img.shields.io/badge/Django-6.1-092E20?logo=django)
![MongoDB](https://img.shields.io/badge/MongoDB-8-47A248?logo=mongodb&logoColor=fff)
![OpenAI](https://img.shields.io/badge/OpenAI-Responses_API-412991?logo=openai)

[Funktionen](#funktionen) · [Screenshots](#screenshots) · [Technologien](#technologien) ·
[Architektur](#architektur) · [Installation](#installation) · [Deployment](#deployment)

</div>

---

## Worum geht es?

Allgemeine Chatbots erfinden Orte, Preise und Öffnungszeiten. Jaajoo geht den umgekehrten Weg:
Unternehmen tragen ihre Orte selbst ein, Administratoren prüfen sie, und die KI darf **nur**
empfehlen, was tatsächlich in der Datenbank existiert. Jeder Ort, jeder Menüpunkt und jeder Preis in
einer Antwort wird vor der Auslieferung serverseitig validiert. Reisebudgets berechnet der Server
neu, statt der Rechnung des Modells zu vertrauen.

> Oberfläche und Inhalte sind auf Persisch (von rechts nach links). Code und Dokumentation sind
> auf Deutsch bzw. Englisch.

## Funktionen

**Für Reisende**
- 💬 **Chat-Assistent** (`/chat`) mit Live-Streaming der Antwort (SSE), Fortschrittsanzeige der
  Tool-Aufrufe („suche Cafés in Teheran …“), Stoppen, Wiederholen und Neu generieren sowie einem
  durchsuchbaren Verlauf mit angehefteten Unterhaltungen.
- 🗺️ **Interaktive Antwortblöcke**: Bildkarten für Orte (Bewertung, Kosten pro Person, jetzt
  geöffnet, Signature-Gericht), Speisekarten und **Reisepläne Tag für Tag** mit Zeitleiste und
  serverseitig berechneter Budgetübersicht.
- 🔖 Orte und komplette Reisepläne speichern; jeder Ort öffnet sich in einem Seitenpanel, ohne den
  Chat zu verlassen.

**Für Geschäftsinhaber**
- 🧭 **Registrierungsassistent in 8 Schritten** (Konto, Basisdaten, Standort auf der Karte,
  Kontakt, Öffnungszeiten, Fotos, Menü/Produkte, Prüfung) mit lokalem Entwurf, Bildprüfung im
  Browser und Validierung auf Persisch.
- 📋 Dashboard zur späteren Bearbeitung. Für Speisekarten wird **zuerst ein Link oder QR-Code der
  Online-Karte** abgefragt, danach folgen bis zu **7 Signature-Gerichte**. Geschäfte können bis zu
  **10 Produkte** hervorheben, Freizeit- und Unterkunftsangebote haben kein Limit. Die Limits
  gelten auf Client und Server.

**Für Administratoren** (`/admin`)
- 📊 Dashboard für Nutzung und **KI-Kosten**, Moderationswarteschlange (Freigabe, Ablehnung, Sperre
  mit Notiz), Orte, Nutzer und Rollen, Kategorien und Tags, Provinzen und Städte sowie ein
  Posteingang für das Kontaktformular.
- 🧠 Prüfung von Unterhaltungen mit markierten Validierungsproblemen, Modelleinstellungen zur
  Laufzeit und ein **versionierter System-Prompt** mit Rollback.

**SEO & Inhalte**
- 🔎 Automatisch erzeugte Landingpages für jede Kombination aus **Stadt × Kategorie**, z. B.
  `/city/tehran/cafe` („Café in Teheran“) oder `/city/tehran/escape-room`. Jede Seite hat
  Breadcrumbs, `ItemList`- und `FAQPage`-JSON-LD (die FAQ-Antworten stammen aus echten Daten),
  Links zu verwandten Kategorien und eine Paginierung.
- 🏷️ Ortsseiten mit schema.org-Daten (`Restaurant`, `CafeOrCoffeeShop`, `LocalBusiness`) und
  Open-Graph-Bildern; Seiten „Über uns“, FAQ, Kontakt, AGB und Datenschutz; dynamische
  `sitemap.xml` und `robots.txt`. Beispieldaten sind `noindex` und fehlen in der Sitemap.

## Screenshots

| Startseite | Landingpage „Restaurant in Teheran“ |
| --- | --- |
| ![Startseite](docs/screenshots/home.webp) | ![Landingpage](docs/screenshots/landing.webp) |
| **Ortsseite** | **Registrierungsassistent für Unternehmen** |
| ![Ortsseite](docs/screenshots/place.webp) | ![Registrierungsassistent](docs/screenshots/business.webp) |

## Technologien

| Bereich | Technologie |
| --- | --- |
| Frontend | **Next.js 16** (App Router, Cache Components, Partial Prerendering, `proxy.ts`), **React 19**, **TypeScript** (strict) |
| UI | **Tailwind CSS 4** mit Design-Tokens, **shadcn/ui** (Radix) im RTL-Modus, Schrift Vazirmatn, lucide-Icons, helles und dunkles Theme |
| Formulare & Daten | React Hook Form + **Zod 4**, **TanStack Query 5**, Leaflet-Karten (OpenStreetMap) |
| Backend | **Django 6.1**, **Django REST Framework**, drf-spectacular (OpenAPI / Swagger) |
| Datenbank | **MongoDB 8** über das offizielle `django-mongodb-backend` (ORM, Migrationen, Admin), `2dsphere`-Geoindex, gewichteter Textindex |
| Authentifizierung | JWT (simplejwt) mit rotierenden Refresh-Tokens und eigener Sperrlogik, gespeichert in **httpOnly-Cookies** hinter einem Next.js-BFF |
| KI | **OpenAI Responses API**: Tool Calling, strikte Ausgabe per JSON-Schema, Streaming, `store=false` |
| Medien | Pillow-Pipeline (prüfen → EXIF-Drehung → verkleinern → WebP + Thumbnails), lokal oder S3-kompatibel |
| Qualität | pytest (173 Tests), Vitest, Ruff, Black, ESLint, Prettier, CI mit GitHub Actions |
| Infrastruktur | Docker Compose (MongoDB, Backend, Frontend, mongo-express), Frontend bereit für Vercel |

## Architektur

```mermaid
flowchart LR
    B[Browser] -->|Seiten, RSC| N[Next.js 16<br/>BFF + SSR/PPR]
    B -->|/api/backend/*<br/>gleiche Origin, SSE| N
    N -->|JWT aus httpOnly-Cookie| D[Django REST API]
    D --> M[(MongoDB)]
    D -->|Tools, strukturierte Ausgabe| O[OpenAI Responses API]
    O -.->|Function Calls| D
```

### Ablauf einer Chat-Anfrage

```mermaid
sequenceDiagram
    participant U as Nutzer
    participant N as Next.js-Proxy
    participant D as Django-Orchestrator
    participant O as OpenAI
    participant DB as MongoDB
    U->>N: POST /api/backend/chat/stream
    N->>D: weiterleiten (Access-Token angehängt, bei Bedarf erneuert)
    D->>O: Instruktionen + Verlauf + Tools (Stream)
    loop bis zu N Tool-Runden
        O-->>D: Function Call (search_places, get_menu, …)
        D->>DB: Abfrage nur freigegebener Orte
        D-->>O: Ergebnis des Tools
    end
    O-->>D: gestreamtes JSON {text, blocks, suggestions}
    D->>D: IDs prüfen, Preise aus der DB ergänzen,<br/>Budget des Reiseplans neu berechnen
    D-->>U: SSE: meta · status · delta · block · done
```

### Technische Schwerpunkte

- **Fundierte KI statt reiner Prompt-Regeln.** Das Modell liefert nur IDs innerhalb eines strikten
  JSON-Schemas und sendet nie selbst Namen, Fotos oder Preise. Der Server prüft, ob jede `place_id`
  existiert und freigegeben ist und ob Menüpunkte zum jeweiligen Ort gehören. Danach ergänzt er die
  echten Preise, berechnet Summen und Budgetaufteilung des Reiseplans neu und speichert jede
  Unstimmigkeit für die Admin-Prüfung.
- **Streaming, das sich sofort anfühlt.** Der Antworttext ist das erste Feld der strukturierten
  Ausgabe. Ein kleiner inkrementeller JSON-Decoder streamt ihn an den Nutzer, während die
  aufwendigeren Blöcke noch entstehen. Unter ASGI läuft die synchrone Verarbeitung in einem
  Worker-Thread, angebunden über einen asynchronen Generator, mit Heartbeats gegen Proxy-Timeouts.
- **Tokens erreichen nie JavaScript.** Eine Backend-for-Frontend-Schicht in Next.js hält die JWTs in
  httpOnly-Cookies und leitet `/api/backend/*` (inklusive SSE) weiter. Access-Tokens werden
  transparent erneuert; ein kurzes Toleranzfenster verhindert Abmeldungen bei parallelen Refreshes.
  Eine Passwortänderung macht alle bestehenden Refresh-Tokens ungültig.
- **MongoDB mit dem Django-ORM.** Das offizielle Backend mit `ObjectId`-Primärschlüsseln. Da die
  Blacklist von simplejwt Integer-Schlüssel voraussetzt, ersetzt ein eigenes Modell die
  Token-Sperrung. Geo- und gewichtete Textindizes entstehen in Migrationen.
- **Faires Ranking.** `rank_score` kombiniert den Admin-Score, eine **Bayes-geglättete**
  Nutzerbewertung (eine einzelne 5★-Bewertung schlägt nicht fünfzig 4,6★-Bewertungen) und ein
  Hervorhebungs-Flag. Die Gewichte sind zur Laufzeit änderbar.
- **Kosten- und Missbrauchsschutz.** Throttling pro Nutzer, Tageslimit für Nachrichten, ein aktiver
  Stream pro Nutzer, Obergrenzen für Ausgabe-Tokens, Gesamt-Tokens und Tool-Runden pro Anfrage,
  Honeypot und Rate-Limit im Kontaktformular sowie eine Preistabelle pro Modell für das
  Kosten-Dashboard.
- **Sauberes RTL.** Durchgehend logische Abstandsklassen, physische Seiten nur für eingebettete
  LTR-Eingaben wie Preise und Passwörter. Persische Ziffern, Toman-Formatierung und Jalali-Datum
  über `Intl`.

Weitere Details: [docs/architecture.md](docs/architecture.md).

## Projektstruktur

```
backend/                 Django 6.1 + DRF (nur MongoDB)
  apps/accounts/         eigenes User-Modell (E-Mail / Mobilnummer / Benutzername), Rollen, JWT, Token-Sperre
  apps/places/           Provinzen, Städte, Kategorien, Tags, Orte, Menüs, Bewertungen, Suche, Ranking, SEO-Daten
  apps/chat/             KI-Orchestrator, Tools, Schemas, Validierung & Budgetprüfung, SSE
  apps/core/             Einstellungen, Bild-Pipeline, Storage, Kontaktnachrichten, persische Fehlermeldungen
frontend/                Next.js 16 + TypeScript
  src/app/               Routen: (site), (chat), (auth), admin, api/ (BFF)
  src/components/        Chat, Antwortblöcke, Registrierungsassistent/Editor, Admin, SEO, UI-Bibliothek
  src/lib/               API-Clients, serverseitig gecachte Abfragen, Formatierung, SEO-Helfer
docs/                    Architektur und Screenshots
docker-compose.yml       MongoDB + Backend + Frontend (+ mongo-express im dev-Profil)
```

## Installation

### Voraussetzungen

- **Docker + Docker Compose** *oder* Python 3.13+, Node.js 22+ und MongoDB 8
- Ein OpenAI-API-Schlüssel (nur für den Chat nötig; alle anderen Seiten funktionieren ohne)

### Mit Docker

```bash
cp backend/.env.example backend/.env       # DJANGO_SECRET_KEY und OPENAI_API_KEY setzen
docker compose --profile dev up --build
docker compose exec backend python manage.py create_admin --username admin
docker compose exec backend python manage.py seed   # Provinzen, Städte, Kategorien, Beispielorte
```

| Dienst | URL |
| --- | --- |
| Website | http://localhost:3000 |
| Admin-Panel | http://localhost:3000/admin |
| API-Dokumentation (Swagger) | http://localhost:8000/api/docs/ |
| Django-Admin (Fallback) | http://localhost:8000/django-admin/ |
| mongo-express (dev-Profil) | http://localhost:8081 |

### Ohne Docker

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

# Frontend (zweites Terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Der Befehl `seed` legt alle 31 Provinzen mit ihren wichtigsten Städten, einen Kategoriebaum und Tags
an, dazu 36 deutlich gekennzeichnete **Beispielorte** in Teheran und Gorgan mit generierten Grafiken.
Beispielorte sind `noindex` und fehlen in der Sitemap. Für eine saubere Produktionsdatenbank
`seed --no-samples` verwenden.

> **Hinweis:** OpenAI lehnt Anfragen von iranischen IP-Adressen ab. Das Backend daher außerhalb des
> Iran hosten oder `OPENAI_BASE_URL` auf ein kompatibles Gateway setzen.

## Konfiguration

Die gesamte Konfiguration erfolgt über Umgebungsvariablen. Vollständige, kommentierte Listen stehen
in [`backend/.env.example`](backend/.env.example) und [`frontend/.env.example`](frontend/.env.example).

| Variable | Ort | Zweck |
| --- | --- | --- |
| `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS` | Backend | Django-Grundeinstellungen |
| `MONGODB_URI`, `MONGODB_DB_NAME` | Backend | Datenbankverbindung (funktioniert mit MongoDB Atlas) |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `FRONTEND_URL` | Backend | Öffentliche Origin des Frontends |
| `PUBLIC_BACKEND_URL` | Backend | Öffentliche URL für Medien-Links |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL` | Backend | KI-Anbieter (nur serverseitig, nie öffentlich) |
| `CHAT_DAILY_MESSAGE_LIMIT`, `THROTTLE_*` | Backend | Missbrauchs- und Kostenlimits |
| `NEXT_PUBLIC_SITE_URL` | Frontend | Canonical-URLs, Sitemap, Open Graph |
| `BACKEND_INTERNAL_URL` | Frontend | Adresse, unter der der Next.js-Server Django erreicht |
| `NEXT_PUBLIC_MEDIA_ORIGIN` | Frontend | Origin der hochgeladenen Bilder (für `next/image`) |
| `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_NAME_EN` | Frontend | Markenname (Standard: جاجو / Jaajoo) |
| `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_INSTAGRAM`, `NEXT_PUBLIC_TELEGRAM` | Frontend | Optionale öffentliche Kontaktkanäle |

## Deployment

### Frontend auf Vercel

1. Repository in Vercel importieren und als **Root Directory** `frontend` wählen. Next.js wird
   automatisch erkannt; eine `vercel.json` ist nicht nötig.
2. Umgebungsvariablen setzen:

   | Variable | Beispiel |
   | --- | --- |
   | `NEXT_PUBLIC_SITE_URL` | `https://jaajoo.vercel.app` (oder eigene Domain) |
   | `BACKEND_INTERNAL_URL` | `https://api.ihre-domain.de` |
   | `NEXT_PUBLIC_MEDIA_ORIGIN` | `https://api.ihre-domain.de` |
   | `NEXT_PUBLIC_APP_NAME` / `NEXT_PUBLIC_APP_NAME_EN` | `جاجو` / `Jaajoo` |

3. Deployen. Die Proxy-Route des Chats setzt `maxDuration = 300`, damit lange gestreamte Antworten
   nicht abbrechen. Auth-Cookies sind in Produktion `Secure`; Vercel stellt HTTPS bereit.

Das Frontend lässt sich auch ohne erreichbares Backend bauen und ausliefern: Öffentliche Seiten
zeigen dann leere Daten. Anmeldung, Chat und Ortslisten benötigen die API.

### Backend

Jeder Container-Host eignet sich (Railway, Render, Fly.io oder ein VPS) mit dem vorhandenen
[`backend/Dockerfile`](backend/Dockerfile) und einer MongoDB-Instanz (z. B. MongoDB Atlas). Für die
Produktion:

- `DJANGO_DEBUG=false` und einen starken `DJANGO_SECRET_KEY` setzen. Die Vercel-Domain in
  `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` und `FRONTEND_URL` eintragen, die API-Domain in
  `DJANGO_ALLOWED_HOSTS`.
- Einmalig `python manage.py migrate`, `create_admin` und `seed --no-samples` ausführen.
- Im Reverse Proxy das Puffern für `/api/v1/chat/stream/` abschalten (`proxy_buffering off` in
  nginx), damit Antworten live ankommen.
- Bei mehreren Workern einen gemeinsamen Cache wie Redis für das Throttling konfigurieren; für viele
  Uploads `STORAGE_BACKEND=s3` mit einem CDN nutzen.

## Tests & Codequalität

```bash
# Backend: Linting, Formatprüfung, 173 Tests (benötigt eine laufende MongoDB)
cd backend && ruff check . && black --check . && pytest

# Frontend: Linting, Typen, Formatierung, Unit-Tests, Produktions-Build
cd frontend && npm run lint && npm run typecheck && npm run format:check && npm test && npm run build
```

GitHub Actions führt beide Pipelines bei jedem Push und Pull Request aus, für die Backend-Tests mit
einem MongoDB-Service-Container ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Roadmap

- [ ] Anmeldung per SMS-Code (OTP; Schnittstelle und Endpunkte sind bereits vorhanden)
- [ ] Foto-Uploads und Moderation für Nutzerbewertungen
- [ ] Kartenansicht mit Clustering auf den Stadtseiten
- [ ] Weitere Städte und eine englische Oberfläche

## Autor

Entwickelt von **[@erfandeve](https://github.com/erfandeve)**. Feedback und Vorschläge sind
willkommen, gerne als Issue.

## Lizenz

Bisher ist keine Open-Source-Lizenz festgelegt; alle Rechte liegen beim Autor. Bitte vor einer
Wiederverwendung des Codes Kontakt aufnehmen.
