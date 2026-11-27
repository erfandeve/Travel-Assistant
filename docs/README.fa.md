# جاجو (Jaajoo) — دستیار هوشمند سفر و کشف مکان‌ها

> جای بعدی‌ات را پیدا کن.

[English README](../README.md)

یک دستیار گفتگومحور فارسی (شبیه ChatGPT) برای برنامه‌ریزی سفر و پیدا کردن رستوران، کافه، مراکز تفریحی و… در شهرهای ایران. پیشنهادها **فقط** از مکان‌های ثبت‌شده در دیتابیس خودمان می‌آیند.

> نام برند در `APP_NAME` (بک‌اند)، `NEXT_PUBLIC_APP_NAME` و `NEXT_PUBLIC_APP_NAME_EN` (فرانت‌اند) تنظیم می‌شود. تصاویر برند در `frontend/src/assets/brand/` و تصویر اشتراک‌گذاری در `frontend/src/app/opengraph-image.jpg` است.

## امکانات

- **گفتگو با دستیار** (`/chat`): پاسخ زنده با SSE، برنامه‌ی سفر روزبه‌روز با بودجه‌ی محاسبه‌شده در سرور، کارت‌های تصویری مکان‌ها، منو، توقف/تولید دوباره، تاریخچه با جستجو/سنجاق/تغییر نام
- **صفحات عمومی و سئو**: صفحه‌ی اصلی، `/city/[slug]` با فیلتر دسته‌بندی، `/places/[slug]` با JSON-LD و Open Graph، `sitemap.xml` و `robots.txt`
- **صاحبان کسب‌وکار**: ویزارد ۸ مرحله‌ای `/business/register`، داشبورد و ویرایشگر کامل
- **پنل مدیریت** `/admin`: آمار و هزینه، صف تأیید، مکان‌ها، کاربران، دسته‌ها و شهرها، بررسی گفتگوها، تنظیمات مدل و پرامپت نسخه‌دار
- **کاربران**: ذخیره‌ی مکان‌ها و برنامه‌های سفر (`/saved`)، تنظیمات پروفایل و تغییر رمز (`/profile`)

## ساختار مخزن

```
backend/    Django 6.1 + DRF + django-mongodb-backend (فقط MongoDB)
frontend/   Next.js 16 (App Router) + TypeScript + Tailwind 4 + shadcn/ui (راست‌چین)
docs/       مستندات معماری و تصمیم‌ها
docker-compose.yml
```

## پیش‌نیازها

- Python 3.13+ و Node.js 22+
- MongoDB 8 (محلی یا از طریق Docker)
- یا فقط Docker و Docker Compose

## راه‌اندازی با Docker

```bash
cp backend/.env.example backend/.env      # مقادیر را پر کنید (OPENAI_API_KEY و DJANGO_SECRET_KEY)
cp .env.example .env                      # اختیاری
docker compose --profile dev up --build
```

| سرویس | آدرس |
| --- | --- |
| فرانت‌اند | http://localhost:3000 |
| API و مستندات Swagger | http://localhost:8000/api/docs/ |
| پنل مدیریت | http://localhost:3000/admin (فقط نقش «مدیر») |
| Django admin (پشتیبان) | http://localhost:8000/django-admin/ |
| mongo-express (فقط پروفایل dev) | http://localhost:8081 |

ساخت مدیر سایت و داده‌ی اولیه (حساب ساخته‌شده با `createsuperuser` نقش «مدیر» دارد و به `/admin` دسترسی پیدا می‌کند):

```bash
docker compose exec backend python manage.py createsuperuser
docker compose exec backend python manage.py seed
```

دستورهای پرکاربرد:

```bash
docker compose logs -f backend          # لاگ بک‌اند
docker compose exec backend pytest      # اجرای تست‌ها (با INSTALL_DEV=true بسازید)
docker compose down                     # توقف (داده‌ها در volumeها می‌مانند)
docker compose down -v                  # توقف و پاک کردن کامل دیتابیس و فایل‌ها
```

## راه‌اندازی محلی (بدون Docker)

**بک‌اند**

```bash
cd backend
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
python manage.py migrate
python manage.py createsuperuser
python manage.py seed            # ۳۱ استان، شهرها، دسته‌ها، تگ‌ها و مکان‌های نمونه
python manage.py runserver 8000
```

**فرانت‌اند**

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

> **نکته‌ی مهم دسترسی:** API شرکت OpenAI درخواست‌هایی را که از IPهای ایران ارسال شوند رد می‌کند. سرور بک‌اند باید خارج از ایران میزبانی شود، یا `OPENAI_BASE_URL` به یک gateway معتبر اشاره کند.

## داده‌ی اولیه (seed)

| دستور | کار |
| --- | --- |
| `python manage.py seed` | ۳۱ استان و شهرهای اصلی، دسته‌بندی‌ها، تگ‌ها و مکان‌های نمونه‌ی گرگان (۱۷) و تهران (۱۹) |
| `python manage.py seed --no-samples` | فقط داده‌های پایه، بدون مکان نمونه |
| `python manage.py seed --reset-samples` | حذف و ساخت دوباره‌ی مکان‌های نمونه |

مکان‌های نمونه با `is_sample=True` علامت خورده‌اند و در متن توضیحشان «داده‌ی نمونه» آمده است. نام کسب‌وکارها، منوها، قیمت‌ها و شماره‌تلفن‌ها ساختگی‌اند و تصاویرشان با Pillow به‌صورت گرافیکی ساخته می‌شوند. پارک‌ها و موزه‌ها نام واقعی دارند، ولی ساعت و قیمتشان فقط برای نمایش است.

## متغیرهای محیطی

### بک‌اند (`backend/.env`)

| متغیر | توضیح |
| --- | --- |
| `APP_NAME` | نام محصول |
| `DJANGO_SECRET_KEY` / `DJANGO_DEBUG` / `DJANGO_ALLOWED_HOSTS` | تنظیمات پایه‌ی جنگو |
| `MONGODB_URI` / `MONGODB_DB_NAME` | اتصال MongoDB |
| `JWT_ACCESS_MINUTES` / `JWT_REFRESH_DAYS` | طول عمر توکن‌ها |
| `JWT_REFRESH_REUSE_GRACE_SECONDS` | مهلت استفاده‌ی هم‌زمان از refresh token چرخیده‌شده |
| `PUBLIC_BACKEND_URL` | آدرس عمومی بک‌اند برای ساخت لینک تصاویر |
| `STORAGE_BACKEND` | `local` یا `s3` |
| `SERVE_MEDIA` | سرو فایل‌های آپلودی توسط خود جنگو |
| `THROTTLE_AUTH` / `THROTTLE_CHAT` | محدودیت تعداد درخواست |
| `OPENAI_API_KEY` | کلید OpenAI — **فقط سمت سرور**، هرگز commit نشود |
| `OPENAI_BASE_URL` | اختیاری؛ برای عبور از gateway یا پروکسی |
| `OPENAI_MODEL` / `OPENAI_SUMMARY_MODEL` | مدل پاسخ‌گویی (پیش‌فرض `gpt-6.1-sol`) و مدل خلاصه‌سازی (پیش‌فرض `gpt-6-luna`) |
| `OPENAI_REASONING_EFFORT` / `OPENAI_TEMPERATURE` | سطح استدلال (پیش‌فرض `low`)؛ temperature فقط وقتی مقدار داشته باشد ارسال می‌شود |
| `OPENAI_MAX_OUTPUT_TOKENS` / `OPENAI_MAX_TOKENS_PER_REQUEST` / `OPENAI_MAX_TOOL_ROUNDS` | سقف توکن هر فراخوانی، سقف کل توکن هر درخواست و سقف دور ابزارها |
| `OPENAI_PRICING` | قیمت هر میلیون توکن برای محاسبه‌ی هزینه در پنل ادمین |
| `CHAT_HISTORY_MESSAGES` / `CHAT_MAX_MESSAGE_CHARS` / `CHAT_DAILY_MESSAGE_LIMIT` | حافظه‌ی گفتگو، حداکثر طول پیام و سقف پیام روزانه‌ی هر کاربر |

### فرانت‌اند (`frontend/.env.local`)

| متغیر | توضیح |
| --- | --- |
| `NEXT_PUBLIC_APP_NAME` | نام محصول |
| `NEXT_PUBLIC_SITE_URL` | آدرس عمومی سایت |
| `NEXT_PUBLIC_MEDIA_ORIGIN` | origin تصاویر بک‌اند (برای `next/image`) |
| `BACKEND_INTERNAL_URL` | آدرس جنگو از دید سرور Next.js |

## کیفیت کد و تست

```bash
# بک‌اند
cd backend && ruff check . && black --check . && pytest

# فرانت‌اند
cd frontend && npm run lint && npm run typecheck && npm run format:check && npm test
```

## نکات استقرار (production)

- `DJANGO_DEBUG=false`، یک `DJANGO_SECRET_KEY` قوی، `DJANGO_ALLOWED_HOSTS`، `CORS_ALLOWED_ORIGINS` و `CSRF_TRUSTED_ORIGINS` را تنظیم کنید. کوکی‌های احراز هویت در production فقط روی HTTPS ارسال می‌شوند.
- فرانت‌اند و بک‌اند را پشت یک reverse proxy با HTTPS قرار دهید و **بافر پاسخ را برای `/api/backend/chat/stream` خاموش کنید** (هدر `X-Accel-Buffering: no` ارسال می‌شود؛ در nginx `proxy_buffering off`) تا پاسخ‌ها زنده برسند.
- محدودیت درخواست (throttle) از cache استفاده می‌کند؛ با چند worker یا چند سرور، یک cache مشترک (مثل Redis) در `CACHES` تنظیم کنید.
- برای فایل‌های آپلودی در مقیاس بالا `STORAGE_BACKEND=s3` (سازگار با S3 مثل MinIO یا آروان) و یک CDN جلوی آن بگذارید.
- کاشی‌های نقشه از OpenStreetMap می‌آیند؛ برای ترافیک بالا سرویس نقشه‌ی تجاری یا tile server اختصاصی در نظر بگیرید.
- مکان‌های نمونه `noindex` هستند و در sitemap نمی‌آیند؛ پیش از راه‌اندازی عمومی با `seed --reset-samples` و سپس حذف آن‌ها از پنل، یا `seed --no-samples` روی دیتابیس تازه شروع کنید.

## رفع اشکال

| مشکل | راه‌حل |
| --- | --- |
| گفتگو خطای «سرویس هوش مصنوعی در دسترس نیست» می‌دهد | `OPENAI_API_KEY` را بررسی کنید؛ وضعیت کلید در `/admin/settings` دیده می‌شود. IP سرور نباید از ایران باشد (یا `OPENAI_BASE_URL` تنظیم شود). |
| پاسخ‌ها یکجا و آخر کار می‌رسند | بافر reverse proxy را برای مسیر استریم خاموش کنید. |
| تصاویر نمایش داده نمی‌شوند | `PUBLIC_BACKEND_URL` (بک‌اند) و `NEXT_PUBLIC_MEDIA_ORIGIN` (فرانت‌اند) باید آدرسی باشند که مرورگر به آن دسترسی دارد. |
| صفحه‌ی چت در تب پنهان روی skeleton می‌ماند | رفتار عادی React 19 در تب‌های پنهان است؛ با نمایش تب درست می‌شود. |
| بعد از چند ویرایش، `next dev` صفحه را hydrate نمی‌کند | سرور dev را دوباره اجرا کنید. |

## وضعیت فازها

- [x] فاز ۱ — زیرساخت، اتصال MongoDB، Next.js راست‌چین، احراز هویت JWT با نقش‌ها
- [x] فاز ۲ — لایه‌ی داده، CRUD، آپلود تصویر، seed، رتبه‌بندی
- [x] فاز ۳ — هسته‌ی هوش مصنوعی و SSE
- [x] فاز ۴ — رابط چت
- [x] فاز ۵ — صاحب کسب‌وکار
- [x] فاز ۶ — پنل ادمین
- [x] فاز ۷ — پرداخت نهایی: صفحات عمومی و سئو، ذخیره‌شده‌ها، پروفایل، حالت‌های خطا، مستندات

جزئیات معماری: [architecture.md](architecture.md)
