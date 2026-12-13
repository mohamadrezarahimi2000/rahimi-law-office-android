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
export const appwriteFunctions = new Functions(client);
export { ID };

export async function callAccountControl(payload) {
  // Forward a short-lived, user-scoped Appwrite JWT to the function.
  // Function execution requests do not automatically include the caller's account JWT.
  const sessionJwt = await appwriteAccount.createJWT();
  const execution = await appwriteFunctions.createExecution({
    functionId: ACCOUNT_CONTROL_FUNCTION_ID,
    body: JSON.stringify(payload),
    async: false,
    xpath: "/",
    method: ExecutionMethod.POST,
    headers: { "x-vakiltime-user-jwt": sessionJwt.jwt },
  });
  let result = {};
  try {
    result = execution.responseBody ? JSON.parse(execution.responseBody) : {};
  } catch {
    throw new Error("پاسخ سرویس حساب کاربری قابل خواندن نیست.");
  }
  if (execution.responseStatusCode >= 400 || result.ok !== true) {
    throw new Error(result.message || result.error || result.code || "درخواست در سرویس حساب کاربری تأیید نشد.");
  }
  return result;
}
