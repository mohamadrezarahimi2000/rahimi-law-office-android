import DeviceSecurity from "../../modules/device-security";
import { callAccountControl } from "./appwrite";

export async function registerSecureDevice(user) {
  const challenge = await callAccountControl({
    action: "issueChallenge",
    forAction: "registerDevice",
  });
  const keyInfo = await DeviceSecurity.createKeyPair(challenge.nonce);
  const timestamp = Date.now();
  const signedPayload = [
    "registerDevice",
    challenge.challengeId,
    challenge.nonce,
    user.$id,
    keyInfo.deviceId,
    String(timestamp),
  ].join(".");
  const signature = await DeviceSecurity.sign(signedPayload);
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
    throw new Error("کلید امنیتی این دستگاه ثبت نشده است.");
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
