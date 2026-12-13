import crypto from "node:crypto";
import { Account, Client, Databases, ID, Query } from "node-appwrite";

const json = (res, status, body) => res.json(body, status);
const required = (...names) => {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length) throw new Error("Missing server configuration: " + missing.join(", "));
};
const b64 = (value) => Buffer.from(value || "", "base64");

function verifySignature(publicKeyPem, message, signature) {
  try {
    return crypto.verify("sha256", Buffer.from(message, "utf8"), publicKeyPem, b64(signature));
  } catch {
    return false;
  }
}

function stableRequestMessage({ challengeId, nonce, userId, deviceId, timestamp, action }) {
  return [action, challengeId, nonce, userId, deviceId, String(timestamp)].join(".");
}

async function bazaarAccessToken() {
  required("BAZAAR_CLIENT_ID", "BAZAAR_CLIENT_SECRET", "BAZAAR_REFRESH_TOKEN");
  const form = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: process.env.BAZAAR_CLIENT_ID,
    client_secret: process.env.BAZAAR_CLIENT_SECRET,
    refresh_token: process.env.BAZAAR_REFRESH_TOKEN,
  });
  const response = await fetch("https://pardakht.cafebazaar.ir/devapi/v2/auth/token/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error("Cafe Bazaar token exchange failed: " + (data.error_description || data.error || response.status));
  }
  return data.access_token;
}

async function validateBazaarPurchase({ product, purchaseToken, packageName }) {
  const accessToken = await bazaarAccessToken();
  const encodedPackage = encodeURIComponent(packageName);
  const encodedSku = encodeURIComponent(product.sku);
  const encodedToken = encodeURIComponent(purchaseToken);
  const path = product.kind === "subscription"
    ? `/devapi/v2/api/applications/${encodedPackage}/subscriptions/${encodedSku}/purchases/${encodedToken}/`
    : `/devapi/v2/api/validate/${encodedPackage}/inapp/${encodedSku}/purchases/${encodedToken}/`;
  const response = await fetch("https://pardakht.cafebazaar.ir" + path, {
    headers: { authorization: "Bearer " + accessToken },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error || data.error_description || data.purchaseState === "REFUNDED" || data.purchased === false) {
    throw new Error("Cafe Bazaar rejected purchase validation.");
  }
  return data;
}

function verifiedExpiry(product, bazaarResult, now) {
  if (product.permanent === true) return null;
  if (product.kind === "subscription") {
    const raw = bazaarResult.expirationTime ?? bazaarResult.endTime ?? bazaarResult.expiryTime;
    const millis = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(millis) || millis <= now) {
      throw new Error("Bazaar subscription response has no valid future expiration.");
    }
    return new Date(millis).toISOString();
  }
  const days = Number(product.durationDays);
  if (!Number.isInteger(days) || days < 1 || days > 36500) {
    throw new Error("In-app product duration is not configured.");
  }
  return new Date(now + days * 86400000).toISOString();
}

export default async ({ req, res, log, error }) => {
  try {
    required(
      "APPWRITE_FUNCTION_API_ENDPOINT",
      "APPWRITE_FUNCTION_PROJECT_ID",
      "APPWRITE_FUNCTION_API_KEY",
      "DATABASE_ID",
      "DEVICES_COLLECTION_ID",
      "CHALLENGES_COLLECTION_ID",
      "SUBSCRIPTIONS_COLLECTION_ID",
      "PAYMENTS_COLLECTION_ID",
      "APP_PACKAGE_NAME",
      "BAZAAR_PRODUCTS_JSON"
    );

    const userJwt = req.headers["x-appwrite-user-jwt"];
    if (!userJwt) return json(res, 401, { ok: false, error: "Authentication required." });

    const userClient = new Client()
      .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
      .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
      .setJWT(userJwt);
    const account = new Account(userClient);
    const user = await account.get();

    const adminClient = new Client()
      .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
      .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
      .setKey(process.env.APPWRITE_FUNCTION_API_KEY);
    const db = new Databases(adminClient);
    const databaseId = process.env.DATABASE_ID;
    const collections = {
      devices: process.env.DEVICES_COLLECTION_ID,
      challenges: process.env.CHALLENGES_COLLECTION_ID,
      subscriptions: process.env.SUBSCRIPTIONS_COLLECTION_ID,
      payments: process.env.PAYMENTS_COLLECTION_ID,
    };

    const body = req.bodyJson || {};
    const action = body.action;
    const now = Date.now();

    if (action === "issueChallenge") {
      const nonce = crypto.randomBytes(32).toString("base64url");
      const challengeId = ID.unique();
      await db.createDocument(databaseId, collections.challenges, challengeId, {
        userId: user.$id,
        nonce,
        expiresAt: new Date(now + 120000).toISOString(),
        usedAt: "",
      });
      return json(res, 200, { ok: true, challengeId, nonce, expiresAt: new Date(now + 120000).toISOString() });
    }

    if (action === "registerDevice" || action === "checkSubscription" || action === "verifyPurchase") {
      const { challengeId, deviceId, timestamp, signature } = body;
      if (!challengeId || !deviceId || !timestamp || !signature) {
        return json(res, 400, { ok: false, error: "Signed device request is incomplete." });
      }
      const ts = Number(timestamp);
      if (!Number.isFinite(ts) || Math.abs(now - ts) > 120000) {
        return json(res, 401, { ok: false, error: "Request timestamp is outside the allowed window." });
      }
      const challenge = await db.getDocument(databaseId, collections.challenges, challengeId);
      if (challenge.userId !== user.$id || challenge.usedAt || Date.parse(challenge.expiresAt) < now) {
        return json(res, 401, { ok: false, error: "Challenge is invalid or expired." });
      }

      let publicKeyPem = body.publicKeyPem;
      if (action !== "registerDevice") {
        const device = await db.getDocument(databaseId, collections.devices, deviceId);
        if (device.userId !== user.$id || device.status !== "active") {
          return json(res, 403, { ok: false, error: "Device is not authorized." });
        }
        publicKeyPem = device.publicKeyPem;
      }
      const message = stableRequestMessage({
        action, challengeId, nonce: challenge.nonce, userId: user.$id, deviceId, timestamp: ts, action,
      });
      if (!verifySignature(publicKeyPem, message, signature)) {
        return json(res, 401, { ok: false, error: "Device signature is invalid." });
      }
      await db.updateDocument(databaseId, collections.challenges, challengeId, { usedAt: new Date(now).toISOString() });

      if (action === "registerDevice") {
        if (!publicKeyPem?.includes("BEGIN PUBLIC KEY")) {
          return json(res, 400, { ok: false, error: "A valid public key is required." });
        }
        const maxDevices = Math.max(1, Math.min(5, Number(process.env.MAX_DEVICES_PER_USER || 1)));
        const existing = await db.listDocuments(databaseId, collections.devices, [
          Query.equal("userId", user.$id),
          Query.equal("status", "active"),
          Query.limit(100),
        ]);
        const already = existing.documents.find((item) => item.deviceId === deviceId);
        if (!already && existing.documents.length >= maxDevices) {
          return json(res, 403, { ok: false, error: "Device limit reached." });
        }
        const deviceDocumentId = already?.$id || deviceId;
        const data = {
          userId: user.$id,
          deviceId,
          publicKeyPem,
          status: "active",
          hardwareBacked: body.hardwareBacked === true,
          attestationStatus: Array.isArray(body.attestationChain) && body.attestationChain.length ? "pending-server-verification" : "unavailable",
          lastSeenAt: new Date(now).toISOString(),
        };
        if (already) await db.updateDocument(databaseId, collections.devices, deviceDocumentId, data);
        else await db.createDocument(databaseId, collections.devices, deviceDocumentId, data);
        return json(res, 200, { ok: true, deviceId, attestationStatus: data.attestationStatus, hardwareBacked: data.hardwareBacked });
      }

      if (action === "checkSubscription") {
        const rows = await db.listDocuments(databaseId, collections.subscriptions, [
          Query.equal("userId", user.$id),
          Query.equal("status", "active"),
          Query.limit(20),
        ]);
        const active = rows.documents
          .filter((item) => item.permanent === true || (item.expiresAt && Date.parse(item.expiresAt) > now))
          .sort((a, b) => Number(b.permanent) - Number(a.permanent) || Date.parse(b.expiresAt || 0) - Date.parse(a.expiresAt || 0))[0];
        await db.updateDocument(databaseId, collections.devices, deviceId, { lastSeenAt: new Date(now).toISOString() });
        return json(res, 200, { ok: true, active: Boolean(active), plan: active?.plan || null, permanent: active?.permanent || false, expiresAt: active?.expiresAt || null });
      }

      if (action === "verifyPurchase") {
        const products = JSON.parse(process.env.BAZAAR_PRODUCTS_JSON);
        const product = products[body.productId];
        if (!product || !body.purchaseToken || !body.orderId) {
          return json(res, 400, { ok: false, error: "Unknown product or incomplete purchase data." });
        }
        const paymentId = crypto.createHash("sha256").update(String(body.orderId)).digest("hex").slice(0, 36);
        try {
          const old = await db.getDocument(databaseId, collections.payments, paymentId);
          if (old.userId !== user.$id || old.productId !== body.productId) {
            return json(res, 409, { ok: false, error: "This order is already associated with another account or product." });
          }
          return json(res, 200, { ok: true, alreadyProcessed: true, plan: old.plan, expiresAt: old.expiresAt || null, permanent: old.permanent === true });
        } catch (e) {
          if (e.code !== 404) throw e;
        }

        const bazaar = await validateBazaarPurchase({
          product,
          purchaseToken: body.purchaseToken,
          packageName: process.env.APP_PACKAGE_NAME,
        });
        const expiresAt = verifiedExpiry(product, bazaar, now);
        const permanent = product.permanent === true;
        const subscriptionId = user.$id;
        const subscription = {
          userId: user.$id,
          plan: product.plan || body.productId,
          status: "active",
          permanent,
          expiresAt: expiresAt || "",
          source: "cafebazaar",
          lastOrderId: String(body.orderId),
        };
        try {
          await db.updateDocument(databaseId, collections.subscriptions, subscriptionId, subscription);
        } catch (e) {
          if (e.code !== 404) throw e;
          await db.createDocument(databaseId, collections.subscriptions, subscriptionId, subscription);
        }
        await db.createDocument(databaseId, collections.payments, paymentId, {
          userId: user.$id,
          deviceId,
          orderId: String(body.orderId),
          productId: body.productId,
          plan: subscription.plan,
          permanent,
          expiresAt: expiresAt || "",
          verifiedAt: new Date(now).toISOString(),
          source: "cafebazaar",
        });
        return json(res, 200, { ok: true, plan: subscription.plan, permanent, expiresAt });
      }
    }

    return json(res, 400, { ok: false, error: "Unsupported action." });
  } catch (e) {
    error(e?.stack || String(e));
    return json(res, 500, { ok: false, error: "Subscription service failed." });
  }
};
