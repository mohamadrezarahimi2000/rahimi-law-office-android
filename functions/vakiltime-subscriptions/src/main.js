import crypto from "node:crypto";

const PROJECT_ID = process.env.APPWRITE_FUNCTION_PROJECT_ID || "6b1e529e0034b9a0039f";
const ENDPOINT = process.env.APPWRITE_FUNCTION_API_ENDPOINT || "https://fra.cloud.appwrite.io/v1";
const DB = "dastyar_accounts";
const TABLES = {
  devices: "account_devices",
  challenges: "vakiltime_challenges",
  subscriptions: "vakiltime_subscriptions",
  payments: "vakiltime_payments",
};
const TRIAL_MS = 10 * 24 * 60 * 60 * 1000;

const respond = (res, status, body) => res.json(body, status);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");
const safeDate = (value) => value ? Date.parse(value) : NaN;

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
    err.payload = parsed;
    throw err;
  }
  return parsed;
}

function verifySignature(publicKeyPem, message, signature) {
  try {
    return crypto.verify(
      "sha256",
      Buffer.from(message, "utf8"),
      publicKeyPem,
      Buffer.from(signature, "base64")
    );
  } catch {
    return false;
  }
}

function signedMessage(action, challengeId, nonce, userId, deviceId, timestamp) {
  return [action, challengeId, nonce, userId, deviceId, String(timestamp)].join(".");
}

async function getRow(table, rowId, headers) {
  try {
    return await api(`/tablesdb/${DB}/tables/${table}/rows/${encodeURIComponent(rowId)}`, "GET", headers);
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

async function createRow(table, rowId, data, headers) {
  return api(`/tablesdb/${DB}/tables/${table}/rows`, "POST", headers, {
    rowId, data, permissions: [],
  });
}

async function patchRow(table, rowId, data, headers) {
  return api(`/tablesdb/${DB}/tables/${table}/rows/${encodeURIComponent(rowId)}`, "PATCH", headers, { data });
}

async function issueChallenge(userId, action, headers, res) {
  const allowed = ["registerDevice", "checkSubscription", "startTrial", "verifyPurchase"];
  if (!allowed.includes(action)) return respond(res, 400, { ok: false, error: "Unsupported challenge action." });
  const challengeId = crypto.randomBytes(18).toString("hex");
  const nonce = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 120000).toISOString();
  await createRow(TABLES.challenges, challengeId, {
    user_id: userId, nonce, expires_at: expiresAt, action,
  }, headers);
  return respond(res, 200, { ok: true, challengeId, nonce, action, expiresAt });
}

async function validateBazaarInApp({ productId, purchaseToken }) {
  const required = ["BAZAAR_CLIENT_ID", "BAZAAR_CLIENT_SECRET", "BAZAAR_REFRESH_TOKEN"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) throw new Error("Cafe Bazaar Developer API credentials are not configured.");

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

  const pkg = encodeURIComponent(process.env.APP_PACKAGE_NAME || "ir.rahimivakil1.lawoffice");
  const sku = encodeURIComponent(productId);
  const token = encodeURIComponent(purchaseToken);
  const url = `https://pardakht.cafebazaar.ir/devapi/v2/api/validate/${pkg}/inapp/${sku}/purchases/${token}/?access_token=${encodeURIComponent(tokenData.access_token)}`;
  const verifyResponse = await fetch(url, { headers: { accept: "application/json" } });
  const purchase = await verifyResponse.json().catch(() => ({}));
  if (!verifyResponse.ok || purchase.error || purchase.error_description || Number(purchase.purchaseState) !== 0) {
    throw new Error("Cafe Bazaar did not confirm a completed, non-refunded purchase.");
  }
  return purchase;
}

function calculateEntitlement(product, existing, now) {
  if (product.permanent === true) return { permanent: true, expiresAt: null };
  const days = Number(product.durationDays);
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    throw new Error("The product duration is not configured correctly.");
  }
  const oldExpiry = existing && existing.permanent !== true ? safeDate(existing.expires_at) : NaN;
  const base = Number.isFinite(oldExpiry) && oldExpiry > now ? oldExpiry : now;
  return { permanent: false, expiresAt: new Date(base + days * 86400000).toISOString() };
}

export default async ({ req, res, log, error }) => {
  try {
    if (req.method !== "POST") return respond(res, 405, { ok: false, error: "POST required." });

    const userJwt = req.headers["x-appwrite-user-jwt"];
    const apiKey = process.env.APPWRITE_FUNCTION_API_KEY || req.headers["x-appwrite-key"];
    if (!userJwt || !apiKey) return respond(res, 401, { ok: false, error: "Authenticated Appwrite session required." });

    const identity = await api("/account", "GET", {
      "X-Appwrite-Project": PROJECT_ID,
      "X-Appwrite-JWT": userJwt,
    });
    const userId = identity.$id;
    if (!userId) return respond(res, 401, { ok: false, error: "Invalid Appwrite session." });

    const adminHeaders = {
      "X-Appwrite-Project": PROJECT_ID,
      "X-Appwrite-Key": apiKey,
      "Content-Type": "application/json",
    };
    const body = req.bodyJson || {};
    const action = String(body.action || "");

    if (action === "issueChallenge") {
      return await issueChallenge(userId, String(body.forAction || ""), adminHeaders, res);
    }

    const challengeId = String(body.challengeId || "");
    const deviceId = String(body.deviceId || "");
    const timestamp = Number(body.timestamp);
    const signature = String(body.signature || "");
    if (!challengeId || !deviceId || deviceId.length > 128 || !Number.isFinite(timestamp) || !signature) {
      return respond(res, 400, { ok: false, error: "Signed request is incomplete." });
    }
    const now = Date.now();
    if (Math.abs(now - timestamp) > 120000) {
      return respond(res, 401, { ok: false, error: "Signed request timestamp expired." });
    }

    const challenge = await getRow(TABLES.challenges, challengeId, adminHeaders);
    const challengeData = challenge?.data || {};
    if (
      !challenge ||
      challengeData.user_id !== userId ||
      challengeData.action !== action ||
      challengeData.used_at ||
      safeDate(challengeData.expires_at) < now
    ) {
      return respond(res, 401, { ok: false, error: "Challenge is invalid, expired, or already used." });
    }

    const deviceRow = await getRow(TABLES.devices, userId, adminHeaders);
    const deviceData = deviceRow?.data || {};
    let publicKeyPem = deviceData.public_key_pem || "";

    if (action === "registerDevice") {
      publicKeyPem = String(body.publicKeyPem || "");
      if (!publicKeyPem.includes("BEGIN PUBLIC KEY")) {
        return respond(res, 400, { ok: false, error: "Valid device public key required." });
      }
    } else {
      if (!deviceRow || deviceData.status !== "active" || !publicKeyPem) {
        return respond(res, 403, { ok: false, error: "Device is not registered for this account." });
      }
    }

    const expectedMessage = signedMessage(action, challengeId, challengeData.nonce, userId, deviceId, timestamp);
    if (!verifySignature(publicKeyPem, expectedMessage, signature)) {
      return respond(res, 401, { ok: false, error: "Device signature verification failed." });
    }

    // Consume the nonce before processing the requested operation.
    await patchRow(TABLES.challenges, challengeId, { used_at: new Date(now).toISOString() }, adminHeaders);

    const deviceHash = sha256(`${PROJECT_ID}:${deviceId}`);

    if (action === "registerDevice") {
      if (deviceRow && deviceData.device_id !== deviceHash) {
        return respond(res, 403, { ok: false, error: "This account is already bound to another device." });
      }
      if (deviceData.public_key_pem && deviceData.public_key_pem !== publicKeyPem) {
        return respond(res, 403, { ok: false, error: "A registered device key cannot be silently replaced." });
      }
      const update = {
        user_id: userId,
        device_id: deviceHash,
        public_key_pem: publicKeyPem,
        hardware_backed: body.hardwareBacked === true,
        attestation_status: Array.isArray(body.attestationChain) && body.attestationChain.length ? "pending-server-verification" : "unverified",
        last_seen_at: new Date(now).toISOString(),
        status: "active",
      };
      if (deviceRow) await patchRow(TABLES.devices, userId, update, adminHeaders);
      else {
        try {
          await createRow(TABLES.devices, userId, update, adminHeaders);
        } catch (e) {
          if (e.status !== 409) throw e;
          const winner = await getRow(TABLES.devices, userId, adminHeaders);
          if (!winner || winner.data?.device_id !== deviceHash || winner.data?.public_key_pem !== publicKeyPem) {
            return respond(res, 403, { ok: false, error: "Account device registration conflict." });
          }
        }
      }
      return respond(res, 200, {
        ok: true,
        deviceBound: true,
        hardwareBacked: update.hardware_backed,
        attestationStatus: update.attestation_status,
        attestationVerified: false,
      });
    }

    if (!deviceRow || deviceData.device_id !== deviceHash || deviceData.status !== "active") {
      return respond(res, 403, { ok: false, error: "This account is not authorized on this device." });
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
        return respond(res, 200, { ok: true, trialActive: true, trialEndsAt: end.toISOString() });
      }
      const trialActive = safeDate(deviceData.trial_ends_at) > now;
      return respond(res, 200, {
        ok: true,
        trialActive,
        trialStartedAt: deviceData.trial_started_at,
        trialEndsAt: deviceData.trial_ends_at || null,
      });
    }

    if (action === "checkSubscription") {
      const subscription = await getRow(TABLES.subscriptions, userId, adminHeaders);
      const sub = subscription?.data || {};
      const paidActive = sub.status === "active" && (
        sub.permanent === true || safeDate(sub.expires_at) > now
      );
      const trialActive = safeDate(deviceData.trial_ends_at) > now;
      return respond(res, 200, {
        ok: true,
        active: paidActive || trialActive,
        entitlement: paidActive ? "paid" : trialActive ? "trial" : "none",
        plan: paidActive ? sub.plan : trialActive ? "trial-10-days" : null,
        permanent: paidActive && sub.permanent === true,
        expiresAt: paidActive ? sub.expires_at || null : trialActive ? deviceData.trial_ends_at : null,
      });
    }

    if (action === "verifyPurchase") {
      const products = JSON.parse(process.env.BAZAAR_PRODUCTS_JSON || "{}");
      const productId = String(body.productId || "");
      const purchaseToken = String(body.purchaseToken || "");
      const orderId = String(body.orderId || "");
      const product = products[productId];
      if (!product || !purchaseToken || !orderId) {
        return respond(res, 400, { ok: false, error: "Unknown SKU or incomplete purchase receipt." });
      }
      const paymentId = sha256(orderId).slice(0, 36);
      const oldPayment = await getRow(TABLES.payments, paymentId, adminHeaders);
      if (oldPayment) {
        const old = oldPayment.data || {};
        if (old.user_id !== userId || old.product_id !== productId) {
          return respond(res, 409, { ok: false, error: "This order is already associated with another account." });
        }
        if (old.status === "verified") {
          return respond(res, 200, { ok: true, alreadyProcessed: true, plan: old.plan, expiresAt: old.expires_at || null, permanent: old.permanent === true });
        }
        const current = await getRow(TABLES.subscriptions, userId, adminHeaders);
        if (current?.data?.last_order_id === orderId) {
          await patchRow(TABLES.payments, paymentId, { status: "verified" }, adminHeaders);
          return respond(res, 200, { ok: true, alreadyProcessed: true, plan: current.data.plan, expiresAt: current.data.expires_at || null, permanent: current.data.permanent === true });
        }
        return respond(res, 409, { ok: false, error: "This order is already being processed. Retry shortly." });
      }

      const bazaar = await validateBazaarInApp({ productId, purchaseToken });
      if (bazaar.orderId && String(bazaar.orderId) !== orderId) {
        return respond(res, 409, { ok: false, error: "Order ID does not match the validated receipt." });
      }

      const current = await getRow(TABLES.subscriptions, userId, adminHeaders);
      const entitlement = calculateEntitlement(product, current?.data || null, now);
      const plan = String(product.plan || productId);
      const paymentData = {
        user_id: userId,
        device_id: deviceHash,
        order_id: orderId,
        product_id: productId,
        plan,
        permanent: entitlement.permanent,
        expires_at: entitlement.expiresAt || null,
        verified_at: new Date(now).toISOString(),
        source: "cafebazaar",
        status: "pending",
      };

      try {
        await createRow(TABLES.payments, paymentId, paymentData, adminHeaders);
      } catch (e) {
        if (e.status === 409) return respond(res, 409, { ok: false, error: "Duplicate order; refresh entitlement status." });
        throw e;
      }

      const subscriptionData = {
        user_id: userId,
        plan,
        status: "active",
        permanent: entitlement.permanent,
        expires_at: entitlement.expiresAt,
        source: "cafebazaar",
        last_order_id: orderId,
      };
      if (current) await patchRow(TABLES.subscriptions, userId, subscriptionData, adminHeaders);
      else {
        try {
          await createRow(TABLES.subscriptions, userId, subscriptionData, adminHeaders);
        } catch (e) {
          if (e.status !== 409) throw e;
          const latest = await getRow(TABLES.subscriptions, userId, adminHeaders);
          if (latest?.data?.last_order_id !== orderId) throw e;
        }
      }
      await patchRow(TABLES.payments, paymentId, { status: "verified" }, adminHeaders);
      return respond(res, 200, { ok: true, plan, permanent: entitlement.permanent, expiresAt: entitlement.expiresAt });
    }

    return respond(res, 400, { ok: false, error: "Unsupported action." });
  } catch (e) {
    error(e?.stack || String(e));
    return respond(res, e.status === 401 ? 401 : 500, {
      ok: false,
      error: "Subscription service failed. Check server configuration and execution logs.",
    });
  }
};
