import { createHash, randomBytes, verify as verifySignature } from "node:crypto";

const ENDPOINT = process.env.APPWRITE_FUNCTION_API_ENDPOINT || "https://fra.cloud.appwrite.io/v1";
const PROJECT_ID = process.env.APPWRITE_FUNCTION_PROJECT_ID || "6b1e529e0034b9a0039f";
const DATABASE_ID = "dastyar_accounts";
const TABLES = {
  devices: "account_devices",
  challenges: "vakiltime_challenges",
  challengeLocks: "vakiltime_challenge_locks",
  subscriptions: "vakiltime_subscriptions",
  payments: "vakiltime_payments",
};
const TRIAL_MS = 30 * 24 * 60 * 60 * 1000;

async function api(path, method, headers, body) {
  const response = await fetch(ENDPOINT + path, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const raw = await response.text();
  let parsed = {};
  try { parsed = raw ? JSON.parse(raw) : {}; } catch { parsed = { message: raw }; }
  if (!response.ok) {
    const err = new Error(parsed.message || `Appwrite request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }
  return parsed;
}

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const timestamp = (value) => value ? Date.parse(value) : NaN;
const deviceHashFor = (deviceId) => sha256(`${PROJECT_ID}:${deviceId}`);
const signedText = (action, challengeId, nonce, userId, deviceId, time) =>
  [action, challengeId, nonce, userId, deviceId, String(time)].join(".");

async function getRow(table, rowId, headers) {
  try {
    const row = await api(`/tablesdb/${DATABASE_ID}/tables/${table}/rows/${encodeURIComponent(rowId)}`, "GET", headers);
    if (!row) return null;
    // Appwrite TablesDB returns row columns at the top level, not under
    // "data". Normalize both response shapes for all entitlement checks.
    if (row.data && typeof row.data === "object") return row;
    const { $id, $sequence, $tableId, $databaseId, $createdAt, $updatedAt, $permissions, ...data } = row;
    return { ...row, data };
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

async function createRow(table, rowId, data, headers) {
  return api(`/tablesdb/${DATABASE_ID}/tables/${table}/rows`, "POST", headers, {
    rowId, data, permissions: [],
  });
}

async function patchRow(table, rowId, data, headers) {
  return api(`/tablesdb/${DATABASE_ID}/tables/${table}/rows/${encodeURIComponent(rowId)}`, "PATCH", headers, { data });
}

function parseDeviceHistory(row) {
  try {
    const value = JSON.parse(String(row?.device_history || "[]"));
    return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

async function findDeviceOwners(deviceHash, headers) {
  const query = JSON.stringify({ method: "limit", values: [1000] });
  const params = new URLSearchParams({ "queries[]": query });
  const result = await api(`/tablesdb/${DATABASE_ID}/tables/${TABLES.devices}/rows?${params.toString()}`, "GET", headers);
  const rows = Array.isArray(result.rows) ? result.rows : [];
  return rows.filter((row) => row.device_id === deviceHash || parseDeviceHistory(row).includes(deviceHash));
}

async function validateBazaarInApp(productId, purchaseToken) {
  const required = ["BAZAAR_CLIENT_ID", "BAZAAR_CLIENT_SECRET", "BAZAAR_REFRESH_TOKEN"];
  if (required.some((key) => !process.env[key])) {
    throw new Error("Cafe Bazaar Developer API credentials are not configured.");
  }

  const form = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: process.env.BAZAAR_CLIENT_ID,
    client_secret: process.env.BAZAAR_CLIENT_SECRET,
    refresh_token: process.env.BAZAAR_REFRESH_TOKEN,
  });
  const tokenResponse = await fetch("https://pardakht.cafebazaar.ir/devapi/v2/auth/token/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form,
  });
  const tokenData = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error("Cafe Bazaar access-token exchange failed.");
  }

  const packageName = encodeURIComponent(process.env.APP_PACKAGE_NAME || "ir.rahimivakil1.lawoffice");
  const sku = encodeURIComponent(productId);
  const token = encodeURIComponent(purchaseToken);
  const url = `https://pardakht.cafebazaar.ir/devapi/v2/api/validate/${packageName}/inapp/${sku}/purchases/${token}/?access_token=${encodeURIComponent(tokenData.access_token)}`;
  const response = await fetch(url, { headers: { accept: "application/json" } });
  const purchase = await response.json().catch(() => ({}));
  if (!response.ok || purchase.error || purchase.error_description || Number(purchase.purchaseState) !== 0) {
    throw new Error("Cafe Bazaar did not confirm a completed, non-refunded purchase.");
  }
  return purchase;
}

function computeEntitlement(product, existing, now) {
  if (product.permanent === true || existing?.permanent === true) {
    return { permanent: true, expiresAt: null };
  }
  const days = Number(product.durationDays);
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    throw new Error("The product duration is not configured correctly.");
  }
  const oldExpiry = timestamp(existing?.expires_at);
  const base = Number.isFinite(oldExpiry) && oldExpiry > now ? oldExpiry : now;
  return { permanent: false, expiresAt: new Date(base + days * 86400000).toISOString() };
}

function verifyDevice(publicKeyPem, text, signature) {
  try {
    return verifySignature("sha256", Buffer.from(text, "utf8"), publicKeyPem, Buffer.from(signature, "base64"));
  } catch {
    return false;
  }
}

async function getIdentity(userJwt) {
  return api("/account", "GET", {
    "X-Appwrite-Project": PROJECT_ID,
    "X-Appwrite-JWT": userJwt,
  });
}

async function issueChallenge(userId, action, adminHeaders, res) {
  const allowed = ["registerDevice", "checkSubscription", "startTrial", "verifyPurchase"];
  if (!allowed.includes(action)) return res.json({ ok: false, code: "INVALID_ACTION" }, 400);
  const challengeId = randomBytes(18).toString("hex");
  const nonce = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 120000).toISOString();
  await createRow(TABLES.challenges, challengeId, {
    user_id: userId,
    nonce,
    expires_at: expiresAt,
    action,
  }, adminHeaders);
  return res.json({ ok: true, challengeId, nonce, action, expiresAt }, 200);
}

export default async ({ req, res, log, error }) => {
  try {
    if (req.method !== "POST") return res.json({ ok: false, code: "METHOD_NOT_ALLOWED" }, 405);

    const userJwt = req.headers["x-appwrite-user-jwt"];
    const apiKey = req.headers["x-appwrite-key"] || process.env.APPWRITE_FUNCTION_API_KEY;
    if (!userJwt || !apiKey) {
      return res.json({ ok: false, code: "AUTH_REQUIRED", message: "ورود به حساب کاربری الزامی است." }, 401);
    }

    const identity = await getIdentity(userJwt);
    const userId = identity.$id;
    if (!userId) return res.json({ ok: false, code: "AUTH_REQUIRED" }, 401);

    const adminHeaders = {
      "X-Appwrite-Project": PROJECT_ID,
      "X-Appwrite-Key": apiKey,
      "Content-Type": "application/json",
    };
    const input = req.bodyJson || {};
    const action = String(input.action || "status");
    const deviceId = String(input.deviceId || "").trim();
    const now = Date.now();

    // Administrator-only device recovery and revocation. Appwrite user labels are assigned only by project administrators.
    if (action === "adminResetDevice" || action === "adminRevokeDevice") {
      const labels = Array.isArray(identity.labels) ? identity.labels : [];
      if (!labels.includes("admin")) return res.json({ ok: false, code: "ADMIN_REQUIRED" }, 403);
      const targetUserId = String(input.targetUserId || "");
      if (!targetUserId) return res.json({ ok: false, code: "TARGET_USER_REQUIRED" }, 400);
      const target = await getRow(TABLES.devices, targetUserId, adminHeaders);
      if (!target) return res.json({ ok: false, code: "DEVICE_NOT_FOUND" }, 404);
      if (action === "adminRevokeDevice") {
        await patchRow(TABLES.devices, targetUserId, { status: "revoked" }, adminHeaders);
        return res.json({ ok: true, revoked: true, targetUserId }, 200);
      }
      const history = new Set(parseDeviceHistory(target.data));
      const previousDeviceId = String(target.data.device_id || "");
      if (previousDeviceId && previousDeviceId !== "pending-device-registration") history.add(previousDeviceId);
      await patchRow(TABLES.devices, targetUserId, {
        device_id: "pending-device-registration",
        device_history: JSON.stringify(Array.from(history).slice(-50)),
        public_key_pem: "",
        hardware_backed: false,
        attestation_status: "reset",
        attestation_chain: "",
        status: "pending-device-registration",
      }, adminHeaders);
      return res.json({ ok: true, reset: true, targetUserId, trialPreserved: true }, 200);
    }

    // Backward-compatible path for existing Dastyar account-control clients.
    if (action === "status" || action === "start_trial") {
      if (!deviceId || deviceId.length > 256) return res.json({ ok: false, code: "DEVICE_ID_REQUIRED" }, 400);
      const deviceHash = deviceHashFor(deviceId);
      const row = await getRow(TABLES.devices, userId, adminHeaders);
      let current = row?.data || null;
      if (!current) {
        try {
          const created = await createRow(TABLES.devices, userId, {
            user_id: userId,
            device_id: deviceHash,
            status: "active",
          }, adminHeaders);
          current = created.data || {};
        } catch (e) {
          if (e.status !== 409) throw e;
          const raced = await getRow(TABLES.devices, userId, adminHeaders);
          current = raced?.data || null;
        }
      }
      if (!current || current.device_id !== deviceHash || current.status !== "active") {
        return res.json({
          ok: false,
          code: "DEVICE_LOCKED",
          message: "این حساب قبلاً روی دستگاه دیگری ثبت شده است. تغییر دستگاه فقط با بازیابی و تأیید مدیر امکان‌پذیر است.",
        }, 403);
      }
      if (action === "start_trial" && !current.trial_started_at) {
        const start = new Date(now);
        const end = new Date(now + TRIAL_MS);
        const updated = await patchRow(TABLES.devices, userId, {
          trial_started_at: start.toISOString(),
          trial_ends_at: end.toISOString(),
        }, adminHeaders);
        current = updated.data || current;
      }
      return res.json({
        ok: true,
        userId,
        deviceBound: true,
        trialStarted: Boolean(current.trial_started_at),
        trialStartedAt: current.trial_started_at || null,
        trialEndsAt: current.trial_ends_at || null,
        trialActive: Boolean(current.trial_ends_at && timestamp(current.trial_ends_at) > now),
      }, 200);
    }

    if (action === "issueChallenge") {
      return await issueChallenge(userId, String(input.forAction || ""), adminHeaders, res);
    }

    if (!["registerDevice", "checkSubscription", "startTrial", "verifyPurchase"].includes(action)) {
      return res.json({ ok: false, code: "INVALID_ACTION" }, 400);
    }
    if (!deviceId || deviceId.length > 128) return res.json({ ok: false, code: "DEVICE_ID_REQUIRED" }, 400);

    const challengeId = String(input.challengeId || "");
    const requestTime = Number(input.timestamp);
    const signature = String(input.signature || "");
    if (!challengeId || !Number.isFinite(requestTime) || !signature || Math.abs(now - requestTime) > 120000) {
      return res.json({ ok: false, code: "SIGNED_REQUEST_INVALID" }, 401);
    }

    const challenge = await getRow(TABLES.challenges, challengeId, adminHeaders);
    const challengeData = challenge?.data || {};
    if (
      !challenge ||
      challengeData.user_id !== userId ||
      challengeData.action !== action ||
      challengeData.used_at ||
      timestamp(challengeData.expires_at) < now
    ) {
      return res.json({ ok: false, code: "CHALLENGE_INVALID" }, 401);
    }

    const deviceRow = await getRow(TABLES.devices, userId, adminHeaders);
    const deviceData = deviceRow?.data || {};
    let publicKeyPem = deviceData.public_key_pem || "";
    if (action === "registerDevice") {
      publicKeyPem = String(input.publicKeyPem || "");
      if (!publicKeyPem.includes("BEGIN PUBLIC KEY")) {
        return res.json({ ok: false, code: "PUBLIC_KEY_REQUIRED" }, 400);
      }
    } else if (!deviceRow || deviceData.status !== "active" || !publicKeyPem) {
      return res.json({ ok: false, code: "DEVICE_NOT_REGISTERED" }, 403);
    }

    const signedPayload = signedText(action, challengeId, challengeData.nonce, userId, deviceId, requestTime);
    if (!verifyDevice(publicKeyPem, signedPayload, signature)) {
      return res.json({ ok: false, code: "DEVICE_SIGNATURE_INVALID" }, 401);
    }

    // Atomically claim this challenge row ID. A second concurrent request cannot replay it.
    try {
      await createRow(TABLES.challengeLocks, challengeId, {
        user_id: userId,
        used_at: new Date(now).toISOString(),
        action,
      }, adminHeaders);
    } catch (e) {
      if (e.status === 409) return res.json({ ok: false, code: "CHALLENGE_ALREADY_USED" }, 401);
      throw e;
    }
    await patchRow(TABLES.challenges, challengeId, { used_at: new Date(now).toISOString() }, adminHeaders);

    const deviceHash = deviceHashFor(deviceId);
    if (action === "registerDevice") {
      // A physical device can be bound to only one account; this prevents
      // creating fresh trial accounts on the same installation/device.
      // Block a different account from claiming any current or previously bound device.
      // Device history is retained when an administrator resets a binding, so a reset
      // cannot be used to recycle an old device into another free-trial account.
      const owners = await findDeviceOwners(deviceHash, adminHeaders);
      if (owners.some((row) => row.user_id && row.user_id !== userId)) {
        return res.json({ ok: false, code: "DEVICE_ALREADY_USED_FOR_TRIAL", message: "این دستگاه قبلاً به حساب دیگری متصل شده است و امکان دریافت دوره رایگان مجدد وجود ندارد." }, 403);
      }
      // Re-registration is idempotent only for the already-bound key.
      // A different key/device requires an explicit administrator recovery action,
      // which first changes the row status to pending-device-registration.
      if (deviceRow && deviceData.status === "revoked") {
        return res.json({ ok: false, code: "DEVICE_REVOKED", message: "دسترسی این دستگاه لغو شده است؛ بازیابی فقط توسط مدیر امکان‌پذیر است." }, 403);
      }
      if (deviceRow && deviceData.status !== "pending-device-registration" &&
          (deviceData.device_id !== deviceHash || deviceData.public_key_pem !== publicKeyPem)) {
        return res.json({ ok: false, code: "DEVICE_CHANGE_REQUIRES_ADMIN", message: "تغییر یا ثبت مجدد دستگاه نیازمند تأیید مدیر است." }, 403);
      }
      if (deviceRow && !["active", "pending-device-registration"].includes(deviceData.status)) {
        return res.json({ ok: false, code: "DEVICE_STATE_INVALID", message: "وضعیت دستگاه برای ثبت مجدد معتبر نیست." }, 403);
      }
      const chain = Array.isArray(input.attestationChain) ? input.attestationChain : [];
      const record = {
        user_id: userId,
        device_id: deviceHash,
        public_key_pem: publicKeyPem,
        hardware_backed: false,
        attestation_status: chain.length ? "pending-server-verification" : "unverified",
        attestation_chain: chain.length ? JSON.stringify(chain) : "",
        last_seen_at: new Date(now).toISOString(),
        status: "active",
      };
      if (deviceRow) {
        await patchRow(TABLES.devices, userId, record, adminHeaders);
      } else {
        try {
          await createRow(TABLES.devices, userId, record, adminHeaders);
        } catch (e) {
          if (e.status !== 409) throw e;
          const raced = await getRow(TABLES.devices, userId, adminHeaders);
          if (!raced || raced.data?.device_id !== deviceHash || raced.data?.public_key_pem !== publicKeyPem) {
            return res.json({ ok: false, code: "DEVICE_REGISTRATION_CONFLICT" }, 403);
          }
        }
      }
      return res.json({
        ok: true,
        deviceBound: true,
        attestationStatus: record.attestation_status,
        attestationVerified: false,
      }, 200);
    }

    if (!deviceRow || deviceData.device_id !== deviceHash || deviceData.status !== "active") {
      return res.json({ ok: false, code: "DEVICE_LOCKED" }, 403);
    }
    await patchRow(TABLES.devices, userId, { last_seen_at: new Date(now).toISOString() }, adminHeaders);

    if (action === "startTrial") {
      if (!deviceData.trial_started_at) {
        const start = new Date(now);
        const end = new Date(now + TRIAL_MS);
        await patchRow(TABLES.devices, userId, {
          trial_started_at: start.toISOString(),
          trial_ends_at: end.toISOString(),
        }, adminHeaders);
        return res.json({ ok: true, trialActive: true, trialEndsAt: end.toISOString() }, 200);
      }
      return res.json({
        ok: true,
        trialActive: timestamp(deviceData.trial_ends_at) > now,
        trialStartedAt: deviceData.trial_started_at,
        trialEndsAt: deviceData.trial_ends_at || null,
      }, 200);
    }

    if (action === "checkSubscription") {
      const row = await getRow(TABLES.subscriptions, userId, adminHeaders);
      const sub = row?.data || {};
      const paidActive = sub.status === "active" && (sub.permanent === true || timestamp(sub.expires_at) > now);
      const trialActive = timestamp(deviceData.trial_ends_at) > now;
      return res.json({
        ok: true,
        active: paidActive || trialActive,
        entitlement: paidActive ? "paid" : trialActive ? "trial" : "none",
        plan: paidActive ? sub.plan : trialActive ? "trial-30-days" : null,
        permanent: paidActive && sub.permanent === true,
        expiresAt: paidActive ? sub.expires_at || null : trialActive ? deviceData.trial_ends_at : null,
      }, 200);
    }

    if (action === "verifyPurchase") {
      const products = JSON.parse(process.env.BAZAAR_PRODUCTS_JSON || "{}");
      const productId = String(input.productId || "");
      const purchaseToken = String(input.purchaseToken || "");
      const orderId = String(input.orderId || "");
      const planCatalog = {
        vakiltime_monthly: { plan: "monthly", durationDays: 30, permanent: false },
        vakiltime_quarterly: { plan: "quarterly", durationDays: 90, permanent: false },
        vakiltime_lifetime: { plan: "lifetime", durationDays: 0, permanent: true },
      };
      const product = planCatalog[productId] && products[productId]
        ? { ...products[productId], ...planCatalog[productId] }
        : null;
      if (!product || !purchaseToken || !orderId) {
        return res.json({ ok: false, code: "PURCHASE_DATA_INCOMPLETE" }, 400);
      }

      // Use the purchase token hash, not the client-supplied order ID, as the idempotency key.
      const paymentId = sha256(purchaseToken).slice(0, 36);
      let pendingPayment = false;
      const previousPayment = await getRow(TABLES.payments, paymentId, adminHeaders);
      if (previousPayment) {
        const previous = previousPayment.data || {};
        if (previous.user_id !== userId || previous.product_id !== productId) {
          return res.json({ ok: false, code: "PURCHASE_TOKEN_ALREADY_CLAIMED" }, 409);
        }
        if (previous.status === "verified") {
          return res.json({ ok: true, alreadyProcessed: true, plan: previous.plan, expiresAt: previous.expires_at || null, permanent: previous.permanent === true }, 200);
        }
        const current = await getRow(TABLES.subscriptions, userId, adminHeaders);
        const previousExpiry = timestamp(previous.expires_at);
        const currentExpiry = timestamp(current?.data?.expires_at);
        const alreadyApplied = current?.data?.last_purchase_id === paymentId ||
          current?.data?.permanent === true ||
          (Number.isFinite(previousExpiry) && Number.isFinite(currentExpiry) && currentExpiry >= previousExpiry);
        if (alreadyApplied) {
          await patchRow(TABLES.payments, paymentId, { status: "verified" }, adminHeaders);
          return res.json({ ok: true, alreadyProcessed: true, plan: current?.data?.plan || previous.plan, expiresAt: current?.data?.expires_at || null, permanent: current?.data?.permanent === true }, 200);
        }
        if (previous.status !== "pending") return res.json({ ok: false, code: "ORDER_PROCESSING" }, 409);
        pendingPayment = true;
      }

      const bazaar = await validateBazaarInApp(productId, purchaseToken);
      if (String(bazaar.developerPayload || "") !== `vakiltime:${userId}`) {
        return res.json({ ok: false, code: "PURCHASE_ACCOUNT_MISMATCH" }, 409);
      }
      if (bazaar.orderId && String(bazaar.orderId) !== orderId) {
        return res.json({ ok: false, code: "ORDER_ID_MISMATCH" }, 409);
      }
      const current = await getRow(TABLES.subscriptions, userId, adminHeaders);
      const entitlement = computeEntitlement(product, current?.data || null, now);
      const plan = String(product.plan || productId);
      const paymentRecord = {
        user_id: userId,
        device_id: deviceHash,
        order_id: orderId,
        product_id: productId,
        plan,
        permanent: entitlement.permanent,
        expires_at: entitlement.expiresAt,
        verified_at: new Date(now).toISOString(),
        source: "cafebazaar",
        status: "pending",
      };
      if (!pendingPayment) {
        try {
          await createRow(TABLES.payments, paymentId, paymentRecord, adminHeaders);
        } catch (e) {
          if (e.status === 409) return res.json({ ok: false, code: "DUPLICATE_PURCHASE_RETRY_STATUS" }, 409);
          throw e;
        }
      } else {
        await patchRow(TABLES.payments, paymentId, {
          order_id: orderId,
          expires_at: entitlement.expiresAt,
          plan,
          permanent: entitlement.permanent,
          verified_at: new Date(now).toISOString(),
        }, adminHeaders);
      }

      const subscriptionRecord = {
        user_id: userId,
        plan,
        status: "active",
        permanent: entitlement.permanent,
        expires_at: entitlement.expiresAt,
        source: "cafebazaar",
        last_order_id: orderId,
        last_purchase_id: paymentId,
      };
      if (current) {
        await patchRow(TABLES.subscriptions, userId, subscriptionRecord, adminHeaders);
      } else {
        try {
          await createRow(TABLES.subscriptions, userId, subscriptionRecord, adminHeaders);
        } catch (e) {
          if (e.status !== 409) throw e;
          const latest = await getRow(TABLES.subscriptions, userId, adminHeaders);
          if (latest?.data?.last_order_id !== orderId) throw e;
        }
      }
      await patchRow(TABLES.payments, paymentId, { status: "verified" }, adminHeaders);
      return res.json({ ok: true, plan, permanent: entitlement.permanent, expiresAt: entitlement.expiresAt }, 200);
    }

    return res.json({ ok: false, code: "INVALID_ACTION" }, 400);
  } catch (e) {
    error(`Account and subscription control failed: ${e.message}`);
    const status = e.status === 401 ? 401 : 500;
    return res.json({
      ok: false,
      code: "BACKEND_ERROR",
      message: status === 401 ? "نشست ورود معتبر نیست؛ دوباره وارد شوید." : "ارتباط با سرویس حساب یا اشتراک برقرار نشد.",
    }, status);
  }
};
