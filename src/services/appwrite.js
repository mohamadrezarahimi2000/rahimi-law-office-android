import "react-native-url-polyfill/auto";
import { Account, Client, ExecutionMethod, Functions, ID } from "react-native-appwrite";

export const APPWRITE_ENDPOINT = "https://fra.cloud.appwrite.io/v1";
export const APPWRITE_PROJECT_ID = "6b1e529e0034b9a0039f";
export const APPWRITE_PLATFORM = "ir.rahimivakil1.lawoffice";
export const ACCOUNT_CONTROL_FUNCTION_ID = "dastyar-account-control";

const client = new Client()
  .setEndpoint(APPWRITE_ENDPOINT)
  .setProject(APPWRITE_PROJECT_ID)
  .setPlatform(APPWRITE_PLATFORM);

export const appwriteAccount = new Account(client);
export { ID };

// Invoke the function with the existing authenticated Appwrite session.
// Do not mint a second JWT or create a second client: that can cause
// competing authentication credentials/cookie handling in the same flow.
const functions = new Functions(client);

export async function callAccountControl(payload) {
  let execution;
  try {
    execution = await functions.createExecution({
      functionId: ACCOUNT_CONTROL_FUNCTION_ID,
      body: JSON.stringify(payload),
      async: false,
      xpath: "/",
      method: ExecutionMethod.POST,
    });
  } catch (e) {
    console.warn("[VakilTime Account Control Request]", { code: e?.code ?? null, type: e?.type ?? null, message: e?.message || "unknown" });
    throw e;
  }

  let result = {};
  try {
    result = execution.responseBody ? JSON.parse(execution.responseBody) : {};
  } catch {
    throw new Error("پاسخ سرویس حساب کاربری قابل خواندن نیست.");
  }
  if (execution.responseStatusCode >= 400 || result.ok !== true) {
    const failure = new Error(result.message || result.error || result.code || "درخواست در سرویس حساب کاربری تأیید نشد.");
    failure.code = execution.responseStatusCode;
    failure.type = result.code || "ACCOUNT_CONTROL_REJECTED";
    console.warn("[VakilTime Account Control Response]", { status: execution.responseStatusCode, type: failure.type, message: failure.message });
    throw failure;
  }
  return result;
}
