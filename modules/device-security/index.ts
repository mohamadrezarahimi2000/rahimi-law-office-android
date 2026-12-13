import { requireNativeModule } from "expo-modules-core";

type DeviceKeyInfo = {
  publicKeyPem: string;
  publicKeyBase64: string;
  deviceId: string;
  hardwareBacked: boolean;
  strongBoxBacked: boolean;
  attestationChain: string[];
};

type DeviceSecurityNative = {
  createKeyPair(attestationChallenge?: string | null): Promise<DeviceKeyInfo>;
  sign(payload: string): Promise<string>;
  getKeyStatus(): Promise<{
    registered: boolean;
    deviceId?: string;
    hardwareBacked: boolean;
    strongBoxBacked: boolean;
  }>;
  deleteKey(): Promise<boolean>;
};

export default requireNativeModule<DeviceSecurityNative>("DeviceSecurity");
