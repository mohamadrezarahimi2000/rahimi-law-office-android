# وکیل تایم — کنترل حساب، دستگاه و اشتراک

## معماری مستقرشده
این پیاده‌سازی از همان پروژه Appwrite موجود استفاده می‌کند و Function جدیدی ایجاد نمی‌کند؛ محدودیت تعداد Functionها در پلن باعث شد تابع فعال `dastyar-account-control` توسعه داده شود تا مسیر قبلی کنترل دستگاه و دوره آزمایشی حفظ شود.

- Appwrite Project ID: `6b1e529e0034b9a0039f`
- Endpoint: `https://fra.cloud.appwrite.io/v1`
- Database: `dastyar_accounts`
- Function: `dastyar-account-control`
- Android package: `ir.rahimivakil1.lawoffice`
- Runtime: Node.js 22
- Timeout: 30 seconds
- Function deployment currently activated after build.
- The Android platform `vakiltime-android` is registered in the existing Appwrite project.

## Tables and schema

### Existing `account_devices` table — extended
Existing fields `user_id`, `device_id`, `trial_started_at`, `trial_ends_at`, and `status` are retained. Added:
- `public_key_pem` longtext
- `hardware_backed` boolean — remains false until the server validates attestation
- `attestation_status` varchar
- `last_seen_at` datetime
- `attestation_chain` longtext

### `vakiltime_challenges`
Short-lived, single-use signed request challenges: `user_id`, `nonce`, `expires_at`, `used_at`, `action`.

### `vakiltime_subscriptions`
One current entitlement per user: `user_id`, `plan`, `status`, `permanent`, `expires_at`, `source`, `last_order_id`.

### `vakiltime_payments`
Idempotent payment ledger: `user_id`, `device_id`, `order_id`, `product_id`, `plan`, `permanent`, `expires_at`, `verified_at`, `source`, `status`.

The new tables use row security and no client permissions. The Function writes them with its server-side key. The server key is never embedded in the Android application.

## Function actions

- `status` and `start_trial`: retained for backward compatibility with the earlier account-control client.
- `issueChallenge`: authenticated user obtains a short-lived nonce for a specific action.
- `registerDevice`: verifies a signature from the Android Keystore private key, then binds the account to that public key and device hash.
- ``startTrial`: starts the 30-day free trial immediately after registration, only once per account.
- `checkSubscription`: checks paid entitlement or trial using server time.
- `verifyPurchase`: checks the purchase token through Cafe Bazaar Developer API before granting entitlement.

Signed message format:
`action.challengeId.nonce.userId.deviceId.timestamp`

The device identifier is derived from the SHA-256 digest of the public key. The private key remains non-exportable in Android Keystore.

## Cafe Bazaar products

The app and Appwrite environment are configured to use these product IDs:

| Product ID | Plan | Duration | Consumption |
|---|---|---:|---|
| `vakiltime_monthly` | Monthly | 30 days | Consumable |
| `vakiltime_quarterly` | Quarterly | 90 days | Consumable |
| `vakiltime_lifetime` | Lifetime | Permanent | Non-consumable |

These IDs must be created exactly in the Cafe Bazaar developer panel. Time-limited plans are one-time in-app consumable products; each successful purchase adds the configured 30, 90 or 365 days to the existing expiry. All paid plans are consumable; there is no lifetime plan. Displayed prices are 80,000 toman (monthly), 150,000 toman (quarterly), and 400,000 toman (lifetime); Bazaar console prices must be entered in rial. The lifetime product is non-consumable and grants permanent entitlement after server verification.

Appwrite currently has the product map configured, but the live Cafe Bazaar Developer API credentials are not yet present. The following must be entered as Secret Function variables after obtaining them from the Bazaar developer panel:
- `BAZAAR_CLIENT_ID`
- `BAZAAR_CLIENT_SECRET`
- `BAZAAR_REFRESH_TOKEN`

No secret belongs in `app.json`, JavaScript bundles, Kotlin code, GitHub source, or APK.

## Android modules

- `modules/device-security`: EC P-256 key pair, signing, public key export, and Android key-attestation certificate-chain collection.
- `modules/cafe-billing`: Poolakey connection, in-app purchase, subscription query, purchase inventory and consumption.
- `plugins/with-vakiltime-billing.js`: JitPack and Poolakey Android build configuration.
- Appwrite React Native SDK: email/password account creation, session login and function execution.

Poolakey is pinned to official release `2.2.0`. The app uses server-side verification, so Poolakey local RSA validation is disabled with `connect(null)`; the backend is the source of truth.

## Security limits still to complete before production

1. Android key-attestation certificates are collected and stored with status `pending-server-verification`; server-side certificate-chain/root and attestation-extension verification is not yet implemented. Therefore the server does not trust the client-reported hardware-backed flag.
2. Challenge consumption currently uses a one-time row update; harden this with an atomic Appwrite transaction or compare-and-set lock before production.
3. Add a controlled administrator device-reset/revocation workflow. A reinstall that destroys the Keystore alias will require account-device recovery.
4. Configure Bazaar credentials and create the three exact SKU products; then run a real purchase/refund/restore/consume test on a device with Cafe Bazaar installed.
5. Authentication uses Appwrite email-and-password accounts. Phone-number OTP, SMS gateways, FarazSMS, and IranPayamak are not part of the app authentication flow. Email/password authentication must be enabled in the Appwrite project settings; account email verification is a separate configuration decision.

## Sources
- Appwrite React Native SDK: https://appwrite.io/docs/quick-starts/react-native
- Appwrite Functions execution: https://appwrite.io/docs/products/functions/execute
- Expo local native modules: https://docs.expo.dev/modules/overview/
- Poolakey official repository: https://github.com/cafebazaar/Poolakey
- Cafe Bazaar Developer API: https://pardakht.cafebazaar.ir/
