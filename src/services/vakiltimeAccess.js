import DeviceSecurity from "../../modules/device-security";
import { callAccountControl } from "./appwrite";

export async function registerSecureDevice(user) {
  const challenge = await callAccountControl({
    action: "issueChallenge",
    forAction: "registerDevice",
  });

  // Android may restore application data after reinstall/device migration while
  // the Android Keystore private key itself is not restorable. Repair an orphaned
  // alias by deleting it and generating a fresh signing key before registration.
  let keyInfo = await DeviceSecurity.createKeyPair(challenge.nonce);
  let timestamp = Date.now();
  let signedPayload = [
    "registerDevice",
    challenge.challengeId,
    challenge.nonce,
    user.$id,
    keyInfo.deviceId,
    String(timestamp),
  ].join(".");
  let signature;
  try {
    signature = await DeviceSecurity.sign(signedPayload);
  } catch (firstError) {
    await DeviceSecurity.deleteKey();
    keyInfo = await DeviceSecurity.createKeyPair(challenge.nonce);
    timestamp = Date.now();
    signedPayload = [
      "registerDevice",
      challenge.challengeId,
      challenge.nonce,
      user.$id,
      keyInfo.deviceId,
      String(timestamp),
    ].join(".");
    signature = await DeviceSecurity.sign(signedPayload);
  }

  const result = await callAccountControl({
    action: "registerDevice",
    challengeId: challenge.challengeId,
    deviceId: keyInfo.deviceId,
    timestamp,
    signature,
    publicKeyPem: keyInfo.publicKeyPem,
    hardwareBacked: keyInfo.hardwareBacked,
    attestationChain: keyInfo.attestationChain || [],
  });
  return { ...result, deviceId: keyInfo.deviceId };
}

export async function signedAccountAction(user, action, extra = {}) {
  const challenge = await callAccountControl({
    action: "issueChallenge",
    forAction: action,
  });
  const keyInfo = await DeviceSecurity.getKeyStatus();
  if (!keyInfo.registered || !keyInfo.deviceId) {
    throw new Error("کلید امنیتی این دستگاه ثبت نشده است؛ یک‌بار خارج شوید و دوباره وارد شوید.");
  }
  const timestamp = Date.now();
  const signedPayload = [
    action,
    challenge.challengeId,
    challenge.nonce,
    user.$id,
    keyInfo.deviceId,
    String(timestamp),
  ].join(".");
  const signature = await DeviceSecurity.sign(signedPayload);
  return callAccountControl({
    action,
    challengeId: challenge.challengeId,
    deviceId: keyInfo.deviceId,
    timestamp,
    signature,
    ...extra,
  });
}

export async function initializeEntitlement(user) {
  await registerSecureDevice(user);
  let status = await signedAccountAction(user, "checkSubscription");
  if (!status.active && status.entitlement === "none") {
    const trial = await signedAccountAction(user, "startTrial");
    if (trial.trialActive) status = await signedAccountAction(user, "checkSubscription");
  }
  return status;
}
