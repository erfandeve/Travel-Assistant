# Architektur & zentrale Entscheidungen

## Überblick

```
Browser ──► Next.js (BFF) ──► Django REST API ──► MongoDB
             │  httpOnly-JWT-Cookies          └──► OpenAI (nur serverseitig)
             └─ /api/backend/*-Proxy (inkl. SSE-Streaming)
```

## Backend

- **Django 6.1 + `django-mongodb-backend` 6.1**: MongoDB ist die einzige Datenbank. ORM,
  Authentifizierung, Admin und Migrationen funktionieren wie gewohnt. Alle Modelle nutzen
  `ObjectIdAutoField`. Die Contrib-Apps (`admin`, `auth`, `contenttypes`) verwenden die AppConfigs in
  `config/mongo_apps.py`, ihre Migrationen liegen neu generiert in `mongo_migrations/` (siehe
  `MIGRATION_MODULES`).
- **Eigenes User-Modell** (`apps.accounts.User`): Login per E-Mail, iranischer Mobilnummer
  (normalisiert auf `09xxxxxxxxx`, persische Ziffern werden akzeptiert) oder, für Mitarbeiter, per
  Benutzername. Alle Felder sind eindeutig, aber optional; partielle Unique-Indizes erlauben viele
  Nutzer ohne Telefonnummer.
- **Rollen**: `user`, `business_owner`, `admin`. Die Admin-Rolle impliziert `is_staff`, damit der
  Django-Admin als Fallback funktioniert. Bei der Selbstregistrierung sind nur `user` und
  `business_owner` wählbar.
- **JWT** (`djangorestframework-simplejwt`): kurzlebige Access-Tokens und rotierende
  Refresh-Tokens. Die `token_blacklist`-App von simplejwt setzt Integer-Primärschlüssel voraus
  (inkompatibel mit MongoDB), daher erfolgt die Sperrung über `accounts.RevokedToken`. Ein durch
  *Rotation* gesperrtes Refresh-Token wird noch `JWT_REFRESH_REUSE_GRACE_SECONDS` lang akzeptiert,
  damit parallele Refreshes niemanden abmelden; ein durch *Logout* gesperrtes Token nie wieder.
  Rollen- und Namens-Claims werden bei jedem Refresh aus der Datenbank gelesen. Sie dienen nur als
  UI-Hinweis, Berechtigungen prüfen immer den aktuellen Nutzer.
- **Fehler**: `apps.core.exceptions.persian_exception_handler` liefert einheitlich
  `{"detail", "code", "errors"}` mit persischen Meldungen.
- **Speicher**: `apps.core.storage.get_default_storage_class` wählt den Storage über
  `STORAGE_BACKEND` (`local` oder S3-kompatibel über django-storages).
- **OTP**: Schnittstelle `apps.accounts.otp.OTPProvider` mit deaktiviertem Standard-Provider. Die
  Endpunkte existieren und liefern 501, bis ein Provider konfiguriert ist.

## Frontend

- **Next.js 16 App Router** mit Cache Components und Partial Prerendering. RTL (`dir="rtl"`,
  `lang="fa"`), Schrift Vazirmatn über `next/font`, shadcn/ui mit `rtl: true` (logische Klassen wie
  `ms-/me-/ps-/pe-`).
- **Design-Tokens** liegen ausschließlich in `src/app/globals.css` (`:root` / `.dark`):
  violettblaue Primärfarbe und ein Markenverlauf von Sonnenaufgang-Orange über Magenta und Violett
  zu Blau (aus dem Jaajoo-Logo), Safran als Akzent, warmer Papierhintergrund, weiche Schatten.
- **Authentifizierung (BFF-Muster)**: Die Route-Handler `/api/auth/{login,register,logout,session}`
  sprechen mit Django und speichern die Tokens in httpOnly-Cookies. Client-Code ruft
  `/api/backend/<pfad>` auf, einen Proxy auf derselben Origin, der das Access-Token anhängt, es bei
  Bedarf erneuert und Antworten streamt (SSE). JavaScript sieht nie ein Token.
- **Routen-Schutz**: `src/proxy.ts` (der Nachfolger der Middleware in Next 16) leitet Gäste und
  falsche Rollen für die UX um; die eigentliche Autorisierung erzwingt Django.
- **Lokalisierung**: `src/lib/format.ts` – persische Ziffern, Toman-Formatierung und
  Jalali-Datumsangaben über `Intl` (`fa-IR-u-ca-persian`, Zeitzone Asia/Tehran).

## Datenschicht (Phase 2)

### Modelle (`apps/places`)

| Modell | Hinweise |
| --- | --- |
| `Province`, `City` | 31 Provinzen und die wichtigsten Städte als Seed; englische Slugs, persische Namen, Koordinaten |
| `Category` | Hierarchisch (`parent`); `kind` (food / entertainment / nature / culture / shopping / lodging) steuert Budgetaufteilung und Eintragslimits |
| `Tag` | `cuisine` / `feature` / `vibe` / `product`; Orte speichern Tag-**Slugs** in einem indizierten `ArrayField` |
| `Place` | Kernobjekt. `status` (pending / approved / rejected / suspended); nur `approved` ist öffentlich und für die KI sichtbar. Denormalisierter `rank_score` für Sortierung in der Datenbank. Optional `menu_url` und `menu_qr` für die vollständige Speisekarte |
| `PlaceImage`, `MenuItem`, `Activity` | Kindobjekte eines Ortes; Bilder erhalten WebP-Thumbnails |
| `Review` | Eine Bewertung pro Nutzer und Ort; aktualisiert `user_rating_avg/count` und `rank_score` über Signals |
| `SavedItem` | Gespeicherter Ort oder eingefrorener Reiseplan aus einer Chat-Antwort |
| `core.SiteSettings` | Singleton: Ranking-Gewichte und KI-Einstellungen (von Admins änderbar) |
| `core.ContactMessage` | Nachrichten aus dem Kontaktformular, im Admin-Panel lesbar |

MongoDB-spezifische Indizes entstehen in `places/migrations/0002_geo_and_text_indexes.py`: ein
`2dsphere`-Index auf der GeoJSON-`location` (beim Speichern aus lat/lng gespiegelt, damit kein
GDAL/GEOS für `django.contrib.gis` nötig ist) und gewichtete `$text`-Indizes
(`default_language: none`, da MongoDB keinen persischen Stemmer hat).

### Eintragslimits

Menüs erlauben maximal 7 Signature-Gerichte (die vollständige Karte wird über Link oder QR-Code
eingebunden), Geschäfte maximal 10 hervorgehobene Produkte. Freizeit- und Unterkunftsangebote haben
kein Limit. Die Grenzen stehen in den Settings (`MENU_ITEMS_LIMIT`, `SHOP_ITEMS_LIMIT`), werden über
`Place.item_limits()` an das Frontend geliefert und serverseitig beim Anlegen erzwungen.

### Ranking (`apps/places/ranking.py`)

```
score = (w_admin·admin/10 + w_user·user_norm + w_featured·featured) / (w_admin + w_user + w_featured)
user_norm = (bayes_avg − 1) / 4,  bayes_avg = (m·C + avg·n) / (C + n)
```

Standardwerte 0,6 / 0,3 / 0,1 mit Prior `m=3,5`, `C=5` (alles in `SiteSettings`). Die
Bayes-Glättung verhindert, dass eine einzelne 5★-Bewertung fünfzig 4,6★-Bewertungen schlägt.
`rank_score` wird beim Speichern, bei Bewertungsänderungen und für alle Orte bei geänderten
Gewichten neu berechnet.

### Suche (`apps/places/search.py`)

`PlaceFilters` und `search_places()` werden von der REST-API und den KI-Tools gemeinsam genutzt.
Stadt, Provinz, Kategorie und Tag akzeptieren Slugs **oder** persische Namen (arabisches ی/ک wird
normalisiert). Kategoriefilter schließen Unterkategorien ein. Die Freitextsuche `q` kombiniert den
Mongo-Textindex, Teilstring-Suche im Namen und Tag-Namen. Der Filter `open_at` läuft in Python auf
einer begrenzten Kandidatenmenge (Öffnungszeiten sind JSON).

### Bilder (`apps/core/images.py`)

Jeder Upload wird mit Pillow geprüft, nach EXIF gedreht, auf maximal 1920 px verkleinert und als
WebP neu kodiert (entfernt Metadaten, entschärft fehlerhafte Dateien). `ThumbnailMixin` erzeugt
Thumbnails neu, wenn sich die Quelle ändert; alte Dateien werden beim Ersetzen oder Löschen entfernt.

### API-Übersicht (`/api/v1/`)

| Endpunkt | Zugriff |
| --- | --- |
| `provinces/`, `cities/?province=&has_places=1`, `categories/`, `tags/` | lesen: öffentlich · schreiben: Admin |
| `places/?city=&category=&tags=&max_cost=&open_now=&q=&ordering=` | öffentlich (nur freigegebene Orte) |
| `places/{slug}/`, `…/menu/`, `…/activities/`, `…/reviews/` | öffentlich · Bewertung schreiben: angemeldet |
| `seo/landing-pages/` | öffentlich: Stadt × Kategorie-Paare mit Inhalt (für Landingpages und Sitemap) |
| `manage/places/` (+ `images/`, `menu-items/`, `activities/`) | Geschäftsinhaber (eigene Orte) · Admin (alle) |
| `manage/places/{id}/approve|reject|suspend|feature|score/` | Admin |
| `contact/` | öffentlich (Rate-Limit + Honeypot) |
| `admin/users/`, `admin/settings/`, `admin/contact-messages/` | Admin |
| `saved/` | Eigentümer der gespeicherten Einträge |

## KI-Kern (Phase 3, `apps/chat`)

### Modellwahl

Standardwerte (per Umgebungsvariable und zur Laufzeit von Admins in `SiteSettings` überschreibbar):

| Zweck | Modell | Begründung |
| --- | --- | --- |
| Chat-Antworten | `gpt-6.1-sol`, `reasoning.effort=low` | Ausgewogenes Modell; etwa 5× günstiger als das Flaggschiff `gpt-6-astra` und schnell genug für Chat |
| Gesprächszusammenfassungen | `gpt-6-luna` | Günstigstes Modell; Zusammenfassungen sind einfach |

Gemessen auf den Seed-Daten: eine Antwort „Burger in Teheran“ ≈ 16 s / 0,017 $; ein kompletter
3-Tage-Reiseplan für Gorgan (14 Tool-Aufrufe) ≈ 54 s / 0,058 $. `temperature` wird nur gesendet,
wenn sie konfiguriert ist; lehnt ein Modell sie ab, wiederholt das Gateway die Anfrage automatisch
ohne.

### Ablauf einer Chat-Runde (`ai/orchestrator.py`)

```
Nachricht ─► Instruktionen (versionierter Prompt + Live-Kontext) + Verlauf (Zusammenfassung + letzte N)
          ─► Responses API (Stream, Tools, strikte json_schema-Antwort, store=false)
               ├─ Function Calls ─► Tools (DB, nur freigegebene Orte) ─► function_call_output ─┐
               │                                                                              │
               └─ finales JSON {text, blocks, suggestions, intent} ◄────── bis zu N Runden ───┘
          ─► serverseitige Validierung & Anreicherung (hydrate.py) ─► SSE-Block-Events ─► Speichern
```

* **Tools** (`ai/tools.py`): `search_places`, `get_place_details`, `get_menu`, `get_activities`,
  `list_cities_with_data`. Strikte Schemas mit Live-Enums für Kategorie- und Tag-Slugs.
* **Strukturierte Ausgabe** (`ai/schemas.py`): `AssistantReply` (Pydantic → striktes JSON-Schema).
  Das Modell referenziert nur IDs und sendet nie Namen, Fotos oder Preise an den Nutzer.
* **Nachvalidierung** (`ai/hydrate.py`): Jede `place_id` muss existieren und freigegeben sein;
  Menüpunkte und Aktivitäten müssen zu diesem Ort gehören; alle Preise kommen aus der Datenbank.
  Summen von Reiseplänen, Ausgaben pro Kategorie, Zielwerte (Budgetaufteilung) und Restbudget werden
  serverseitig neu berechnet (`ai/budget.py`). Pläne über dem Budget erhalten einen Warnhinweis,
  ebenso Orte, die zur geplanten Zeit vermutlich geschlossen sind. Jede Unstimmigkeit wird in
  `Message.validation_issues` für die Admin-Prüfung gespeichert.
* **Text-Streaming**: Das Feld `text` steht im Schema an erster Stelle; `ai/json_stream.py`
  dekodiert es inkrementell aus den JSON-Deltas, sodass Nutzer die Antwort lesen, während die Blöcke
  noch entstehen.
* **Limits**: Throttling pro Nutzer (`THROTTLE_CHAT`), Tageslimit für Nachrichten, ein aktiver
  Stream pro Nutzer, `max_output_tokens` pro Aufruf, Gesamt-Token-Limit pro Anfrage, Limit für
  Tool-Runden (die letzte Runde erzwingt mit `tool_choice=none` eine Antwort) und maximale
  Nachrichtenlänge.
* **Gedächtnis**: die letzten `CHAT_HISTORY_MESSAGES` Nachrichten wörtlich (Assistenten-Nachrichten
  enthalten eine kompakte Übersicht der gezeigten Orte samt IDs, damit Rückfragen wie „zeig mir das
  Menü vom zweiten“ funktionieren) plus eine fortlaufende Zusammenfassung älterer Nachrichten.
* **Datenschutz**: `store=false` (der Reasoning-Zustand wird über `reasoning.encrypted_content`
  weitergereicht); der API-Schlüssel liegt nur in der Backend-Umgebung; HTTP-Client-Logger sind
  stummgeschaltet.

### SSE-Protokoll: `POST /api/v1/chat/stream/`

Body: `{content, conversation_id?}` oder `{conversation_id, regenerate_message_id}`.

| Event | Daten |
| --- | --- |
| `meta` | `{conversation_id, title, user_message_id, assistant_message_id}` |
| `status` | `{stage: "tool" \| "thinking", tool?, label}`: Fortschrittstext auf Persisch |
| `delta` | `{text}`: an die Antwort anhängen |
| `block` | `{index, block}`: angereicherter UI-Block (`place_list`, `place_detail`, `menu`, `itinerary`, `notice`) |
| `suggestions` | `{items: string[]}` |
| `done` | `{status: "complete" \| "stopped", message_id, usage?}` |
| `error` | `{code, message, retry_after?}`: `message` ist für Nutzer bestimmt (Persisch) |

Fehler vor Beginn des Streams liefern JSON mit HTTP-Status: 400 Validierung, 401, 404 fremde
Unterhaltung, 409 anderer Stream läuft, 429 Throttling/Tageslimit, 503 KI nicht konfiguriert. Wird
die Verbindung geschlossen (Stopp-Button), bricht der Upstream-Stream zu OpenAI ab und die
Teilantwort wird als `stopped` gespeichert. Unter ASGI läuft die Runde in einem Worker-Thread, der
über einen asynchronen Generator angebunden ist (Django würde einen synchronen Stream sonst
puffern); Heartbeats alle 15 s verhindern Proxy-Timeouts.

Weitere Endpunkte: `GET/PATCH/DELETE /api/v1/chat/conversations/` (`?q=` Suche, angeheftete
zuerst), `GET /api/v1/chat/suggestions/` (Startvorschläge auf Basis der Städte mit Daten).

## Chat-Oberfläche (Phase 4, `frontend/src/components/chat`)

* **Route**: `app/(chat)/chat/[[...id]]` bedient `/chat` und `/chat/<id>`. Die Server-Komponente
  wartet auf `params` und übergibt `routeId` an `<ChatView>`.
* **Zustand**: `ChatProvider` (im `(chat)`-Layout, überlebt also Navigationen) ist eine
  Reducer-basierte Zustandsmaschine: optimistische Nutzernachricht → streamende Antwort, die von
  SSE-Events aktualisiert wird (`meta` ersetzt temporäre IDs, `status` zeigt den Tool-Fortschritt,
  `delta` hängt Text an, `block`/`suggestions` ergänzen die UI). Erzeugt die erste Nachricht eine
  Unterhaltung, wird die URL per `history.replaceState` (offiziell in den Next-Router integriert) zu
  `/chat/<id>`, ohne den Stream zu unterbrechen. Antworten, die länger als 10 Minuten im Zustand
  `streaming` hängen, markiert das Backend als `error/interrupted`.
* **Stoppen / Wiederholen / Neu generieren**: Stoppen bricht den Fetch ab (das Backend speichert den
  Teiltext als `stopped`); nur die letzte Antwort kann neu generiert werden.
* **Scrollen**: `useStickToBottom` hält die Ansicht nur unten fest, solange der Nutzer unten ist
  (ResizeObserver + Wheel/Touch-Absicht), sonst erscheint ein Button „zur neuesten Nachricht“.
* **Blöcke** (`components/blocks`): `place_list`-Bildkarten (Rang, Badges für hervorgehoben/Beispiel,
  Bewertung, Kosten pro Person, jetzt geöffnet, Signature-Gericht, Aktionen für Menü, Details,
  Karte, Speichern), `place_detail`, `menu`, `itinerary` (Tages-Tabs, RTL-Zeitleiste, Budgetübersicht
  mit Zielwerten, Speichern/Teilen/Drucken) und `notice`. Ein Klick auf einen Ort öffnet ein
  Seitenpanel; der Nutzer verlässt den Chat nie.
* **Sidebar**: gruppiert nach Teheraner Datum (angeheftet / heute / gestern / 7 / 30 Tage / älter),
  Suche mit Debounce, Umbenennen inline, Anheften, Löschen mit Bestätigung; auf Mobilgeräten als
  Sheet.
* **Hinweis zum Testen**: React 19 blendet gestreamte Suspense-Inhalte im nächsten Animation-Frame
  ein. In einem *verborgenen* Browser-Tab feuert `requestAnimationFrame` nicht, daher kann der Chat
  bis zum Anzeigen des Tabs auf dem Skeleton stehen bleiben. Das ist kein Fehler der Anwendung.

## Geschäftsinhaber (Phase 5)

* **Assistent** `/business/register` (8 Schritte: Konto, Basisdaten, Standort, Kontakt,
  Öffnungszeiten, Fotos, Menü/Aktivitäten, Prüfung). Ein react-hook-form- und Zod-Schema
  (`components/business/schema.ts`); „Weiter“ validiert nur die Felder des aktuellen Schritts.
  Textfelder sowie Menü- und Aktivitätsentwürfe bleiben in `localStorage` erhalten (Fotos nicht,
  worauf die UI hinweist).
* **Menüschritt**: Zuerst wird nach einem Link oder QR-Code der Online-Speisekarte gefragt, danach
  folgen bis zu 7 Signature-Gerichte mit Zähler. Bei Geschäften gilt die Obergrenze von 10 Produkten.
* **Konto-Schritt**: Gäste legen direkt ein `business_owner`-Konto an; angemeldete normale Nutzer
  werden über `POST /api/auth/become-business` hochgestuft (liefert frische Tokens mit neuer Rolle).
* **Absenden** legt den Ort als JSON an (Status `pending`) und lädt danach Logo, Cover, QR-Code,
  Galerie, Menüpunkte und Aktivitäten mit sichtbarem Fortschrittsbalken hoch. Schlägt danach etwas
  fehl, landet der Nutzer im Editor, statt ein Duplikat anzulegen.
* **Kartenauswahl**: Leaflet mit OpenStreetMap-Kacheln (kein API-Schlüssel), Klicken, Ziehen und
  Geolokalisierung, zentriert auf die gewählte Stadt.
* **Dashboard** `/business/dashboard`: eigene Orte mit Status, Ablehnungs-/Sperrgrund,
  Admin-Notizen und Statistiken. **Editor** `/business/places/[id]`: Bearbeitung in Tabs mit den
  Feldkomponenten des Assistenten; Fotos, Menü und Aktivitäten speichern sofort; ein abgelehnter Ort
  wird nach Bearbeitung erneut zur Prüfung eingereicht.

## Admin-Panel (Phase 6, `/admin`, nur Admin-Rolle)

| Seite | Funktion |
| --- | --- |
| `/admin` | Kennzahlen (ausstehend, aktive Orte, Nutzer, Nachrichten, Tokens, geschätzte Kosten, fehlgeschlagene Antworten) und Tagesdiagramme, in MongoDB nach Teheraner Datum aggregiert |
| `/admin/queue` | Ausstehende Orte; Freigabe mit einem Klick, Ablehnung mit Pflichtbegründung |
| `/admin/places`, `/new`, `/[id]` | Filterbare Tabelle; Anlegen durch Admins; vollständiger Editor plus Moderationspanel (Freigabe/Ablehnung/Sperre, hervorgehoben, Admin-Score, Notiz an den Inhaber) |
| `/admin/users` | Suche, Filter, Rollenwechsel, Deaktivierung (nicht des eigenen Kontos) |
| `/admin/taxonomy`, `/admin/geo` | CRUD für Kategoriebaum, Tags, Provinzen und Städte; abhängige Einträge sind gegen Löschen geschützt |
| `/admin/conversations` | Nur-Lese-Ansicht mit Tool-Aufrufen, Validierungsproblemen, Intent, Tokens, Kosten und Latenz pro Antwort |
| `/admin/messages` | Posteingang des Kontaktformulars (gelesen/ungelesen, löschen) |
| `/admin/settings` | Ranking-Gewichte, KI-Modell und Limits mit effektiven Werten, versionierter System-Prompt-Editor (unveränderliche Historie, beliebige Version aktivieren, Rückkehr zum Standard) |

Diagramme folgen Regeln für Einzelreihen: ein Farbton, keine Legende, Tooltip pro Balken bei Hover
und Fokus sowie eine Tabelle für Screenreader; die Zeitachse läuft in RTL von rechts nach links.

## Öffentliche Seiten & SEO (Phase 7 und folgende)

* **SEO-Seiten** sind Server-Komponenten, die öffentliche Daten über `lib/server/public-api.ts`
  lesen (`"use cache"` mit `cacheLife`/`cacheTag`, 6 s Timeout und leere Fallbacks, damit der Build
  nie vom Backend abhängt).
* **Ortsseiten** `/places/[slug]`: `generateMetadata` (Titel, Beschreibung, Canonical, OG-Bild),
  schema.org-JSON-LD (`Restaurant` / `CafeOrCoffeeShop` / `LocalBusiness` mit Geo-Daten und
  Gesamtbewertung) und `noindex` für Beispielorte.
* **Landingpages Stadt × Kategorie** `/city/[stadt]/[kategorie]` (z. B. „Café in Teheran“,
  „Escape Room in Teheran“): Breadcrumbs, `ItemList`- und `FAQPage`-JSON-LD mit Antworten aus echten
  Daten (beste Orte, Preisspanne, aktuell geöffnet), verwandte Kategorien und Paginierung. Die
  Endpoint-Daten unterscheiden `count` (echte Orte, entscheidet über Indexierung und Sitemap) und
  `total` (inklusive Beispielorte, entscheidet über interne Links).
* **Statische Seiten**: Über uns, FAQ, Kontakt (Formular mit Admin-Posteingang), AGB und
  Datenschutz; Organization-JSON-LD mit alternativen Schreibweisen der Marke.
* `sitemap.ts` listet statische Seiten, Städte, Landingpages mit echten Orten und alle
  Nicht-Beispielorte; `robots.ts` blendet private Bereiche aus.
* **Konto**: `/saved` (Orte und gespeicherte Reisepläne) und `/profile` (Name, E-Mail, Telefon,
  Avatar, Passwort). Eine Passwortänderung setzt `User.tokens_valid_after` und macht damit alle
  älteren Refresh-Tokens ungültig (andere Geräte werden abgemeldet).
* **Fehler**: eigene `error.tsx` pro Bereich (Website, Chat, Admin) und Not-found-Seiten für
  unbekannte Städte und Orte (mit `noindex`).
