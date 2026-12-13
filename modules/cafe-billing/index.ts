import { requireNativeModule } from "expo-modules-core";

export type BazaarPurchase = {
  orderId: string;
  purchaseToken: string;
  payload: string;
  packageName: string;
  productId: string;
  purchaseTime: number;
  purchaseState: string;
  originalJson: string;
  dataSignature: string;
};

type CafeBillingNative = {
  connect(rsaPublicKey?: string | null): Promise<boolean>;
  disconnect(): Promise<boolean>;
  purchaseProduct(productId: string, payload: string): Promise<BazaarPurchase>;
  subscribeProduct(productId: string, payload: string): Promise<BazaarPurchase>;
  consumeProduct(purchaseToken: string): Promise<boolean>;
  getPurchasedProducts(): Promise<BazaarPurchase[]>;
  getSubscribedProducts(): Promise<BazaarPurchase[]>;
};

export default requireNativeModule<CafeBillingNative>("CafeBilling");
