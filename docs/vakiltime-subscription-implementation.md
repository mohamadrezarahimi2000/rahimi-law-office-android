# وکیل تایم — پیاده‌سازی کنترل اشتراک و دستگاه

## وضعیت این تغییر
این شاخه کد اولیه ماژول Android Keystore و تابع Appwrite را اضافه می‌کند. این کد تا زمان پیکربندی شناسه پروژه، شناسه دیتابیس/کالکشن‌ها، شناسه کالاهای کافه‌بازار و اعتبارنامه Developer API قابل استقرار نهایی نیست. هیچ کلید محرمانه‌ای نباید در مخزن یا APK قرار گیرد.

## معماری
- Android Keystore: کلید EC با منحنی secp256r1 و امضای SHA256withECDSA.
- Appwrite Function: احراز هویت کاربر، صدور challenge یک‌بارمصرف، ثبت دستگاه، کنترل اشتراک و اعتبارسنجی خرید.
- Cafe Bazaar Developer API: اعتبارسنجی سمت سرور با access token؛ هیچ خریدی صرفاً با پاسخ SDK گوشی فعال نمی‌شود.
- Appwrite Database: دستگاه‌ها، challengeها، اشتراک‌ها و تراکنش‌های پرداخت.

## تنظیمات Function
Runtime: Node.js 22 (یا نسخه پشتیبانی‌شده در پروژه Appwrite).
Root directory: `functions/vakiltime-subscriptions`.
Build command: `npm install`.
Entrypoint: `src/main.js`.

متغیرهای لازم:
- `DATABASE_ID`
- `DEVICES_COLLECTION_ID`
- `CHALLENGES_COLLECTION_ID`
- `SUBSCRIPTIONS_COLLECTION_ID`
- `PAYMENTS_COLLECTION_ID`
- `APP_PACKAGE_NAME=ir.rahimivakil1.lawoffice`
- `BAZAAR_CLIENT_ID` (Secret)
- `BAZAAR_CLIENT_SECRET` (Secret)
- `BAZAAR_REFRESH_TOKEN` (Secret)
- `BAZAAR_PRODUCTS_JSON` (JSON map of Bazaar SKU to plan/kind/duration)
- `MAX_DEVICES_PER_USER=1`

نمونه ساختار `BAZAAR_PRODUCTS_JSON`:
```json
{
  "sku_month": {"plan":"monthly","kind":"subscription","permanent":false},
  "sku_quarter": {"plan":"quarterly","kind":"subscription","permanent":false},
  "sku_lifetime": {"plan":"lifetime","kind":"inapp","permanent":true}
}
```
SKUها باید عیناً با شناسه کالاهای ساخته‌شده در پنل توسعه‌دهندگان کافه‌بازار جایگزین شوند. اگر خریدهای مدت‌دار در پنل به‌صورت in-app تعریف شده‌اند، برای هر SKU مقدار `kind` را `inapp` و `durationDays` را مطابق محصول تنظیم کنید.

## ساختار کالکشن‌ها
تمام فیلدهای زیر باید در کالکشن متناظر ساخته شوند و دسترسی نوشتن مستقیم کاربر به کالکشن‌های اشتراک/پرداخت/دستگاه بسته باشد. فقط Function با API Key سمت سرور مجاز به نوشتن است.

### devices
- `userId` string, required, indexed
- `deviceId` string, required, unique
- `publicKeyPem` string, required
- `status` string, required, indexed
- `hardwareBacked` boolean
- `attestationStatus` string
- `lastSeenAt` datetime/string

### challenges
- `userId` string, required, indexed
- `nonce` string, required
- `expiresAt` datetime/string, required, indexed
- `usedAt` string

### subscriptions
- `userId` string, required, unique
- `plan` string, required
- `status` string, required, indexed
- `permanent` boolean
- `expiresAt` string
- `source` string
- `lastOrderId` string

### payments
- `userId` string, required, indexed
- `deviceId` string
- `orderId` string, required, unique
- `productId` string, required
- `plan` string
- `permanent` boolean
- `expiresAt` string
- `verifiedAt` string
- `source` string

## جریان دستگاه
1. کاربر در Appwrite احراز هویت می‌شود.
2. کلاینت action=issueChallenge را اجرا می‌کند.
3. Native module جفت‌کلید را در Android Keystore می‌سازد؛ کلید خصوصی صادرشدنی نیست.
4. کلاینت پیام canonical را با کلید خصوصی امضا می‌کند.
5. Function امضا را با کلید عمومی بررسی و دستگاه را ثبت می‌کند.
6. برای درخواست‌های بعدی challenge تازه صادر می‌شود و درخواست با کلید همان دستگاه امضا می‌شود.

گواهی Attestation فعلاً صرفاً به‌عنوان pending ذخیره می‌شود؛ تا زمان اعتبارسنجی زنجیره گواهی و challenge در سمت سرور نباید آن را معتبر یا hardware-attested اعلام کرد. StrongBox اختیاری است و نبود آن به‌تنهایی نباید مانع استفاده از دستگاه شود.

## جریان خرید
1. Poolakey خرید را در کافه‌بازار آغاز می‌کند.
2. کلاینت orderId، purchaseToken، productId و packageName دریافتی را به Function می‌فرستد.
3. Function با اعتبارنامه محرمانه Developer API، تراکنش را از Bazaar استعلام می‌کند.
4. فقط پس از پاسخ معتبر، اشتراک و رکورد پرداخت در Appwrite ثبت می‌شوند.
5. شناسه سفارش با hash یکتا می‌شود تا فعال‌سازی تکراری کنترل شود.

## موارد تکمیل‌نشده و نیازمند تنظیم واقعی
- شناسه پروژه Appwrite، Endpoint و شناسه دیتابیس/کالکشن‌ها.
- ایجاد/تأیید سه SKU در پنل کافه‌بازار و تعیین نوع دقیق هر SKU.
- Client ID، Client Secret و Refresh Token از پنل Developer API کافه‌بازار؛ این موارد باید فقط به‌صورت Secret در Appwrite ذخیره شوند.
- اتصال Native module و Poolakey به صفحه اشتراک برنامه و افزودن احراز هویت Appwrite به جریان آغاز برنامه.
- اعتبارسنجی واقعی Android Key Attestation و تست نصب/خرید روی دستگاه دارای کافه‌بازار.
- تست race condition و تراکنش اتمیک/قفل سفارش پیش از عرضه عمومی؛ نسخه اولیه باید با کنترل یکتایی و idempotency تقویت شود.

## منابع فنی
- Expo Native Modules: https://docs.expo.dev/workflow/customizing/
- Poolakey: https://github.com/cafebazaar/Poolakey
- Cafe Bazaar Developer API: https://pardakht.cafebazaar.ir/
- Appwrite Function secrets: https://appwrite.io/docs/products/functions/environment-variables
