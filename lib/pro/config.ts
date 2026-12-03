export type ProEnvironment = "test" | "prod";
export type ProCurrency = "USD" | "CNY";

export type ProEnv = {
  PRO_ORDERS?: ProKv;
  PRO_MULTICOLOR_ENABLED?: string;
  PRO_MULTICOLOR_PRICE_USD?: string;
  PRO_MULTICOLOR_PRICE_CNY?: string;
  PRO_SITE_URL?: string;
  WAFFO_ENVIRONMENT?: string;
  WAFFO_MERCHANT_ID?: string;
  WAFFO_PRIVATE_KEY?: string;
  WAFFO_WEBHOOK_PUBLIC_KEY?: string;
  WAFFO_STORE_ID?: string;
  WAFFO_MULTICOLOR_PRODUCT_ID?: string;
};

export type ProKv = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

export type PublicProConfig = {
  enabled: boolean;
  environment?: ProEnvironment;
  prices: Partial<Record<ProCurrency, string>>;
};

export type ServerProConfig = {
  environment: ProEnvironment;
  merchantId: string;
  privateKey: string;
  storeId: string;
  productId: string;
  prices: Partial<Record<ProCurrency, string>>;
  kv: ProKv;
};

export function isProTaskId(value: unknown): value is string {
  return typeof value === "string" && /^mc_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}

export function isProOrderId(value: unknown): value is string {
  return typeof value === "string" && /^ORD_[A-Za-z0-9]{8,64}$/.test(value);
}

export function normalizeProEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function validPrice(value: string | undefined): value is string {
  return Boolean(value && /^(0|[1-9]\d*)\.\d{2}$/.test(value) && Number(value) > 0);
}

export function getServerProConfig(env: ProEnv): ServerProConfig | null {
  if (env.PRO_MULTICOLOR_ENABLED !== "true") return null;
  const environment = env.WAFFO_ENVIRONMENT;
  const prices: Partial<Record<ProCurrency, string>> = {};
  if (validPrice(env.PRO_MULTICOLOR_PRICE_USD)) prices.USD = env.PRO_MULTICOLOR_PRICE_USD;
  if (validPrice(env.PRO_MULTICOLOR_PRICE_CNY)) prices.CNY = env.PRO_MULTICOLOR_PRICE_CNY;
  if (
    (environment !== "test" && environment !== "prod")
    || !env.WAFFO_MERCHANT_ID
    || !env.WAFFO_PRIVATE_KEY
    || !env.WAFFO_STORE_ID
    || !env.WAFFO_MULTICOLOR_PRODUCT_ID
    || !env.PRO_ORDERS
    || Object.keys(prices).length === 0
  ) {
    throw new Error("Pro payments are enabled but not fully configured.");
  }
  return {
    environment,
    merchantId: env.WAFFO_MERCHANT_ID,
    privateKey: env.WAFFO_PRIVATE_KEY,
    storeId: env.WAFFO_STORE_ID,
    productId: env.WAFFO_MULTICOLOR_PRODUCT_ID,
    prices,
    kv: env.PRO_ORDERS,
  };
}

export function getPublicProConfig(env: ProEnv): PublicProConfig {
  const config = getServerProConfig(env);
  if (!config) return { enabled: false, prices: {} };
  return { enabled: true, environment: config.environment, prices: config.prices };
}

export function proSuccessUrl(env: ProEnv, taskId: string): string {
  const base = new URL(env.PRO_SITE_URL || "https://flip3d.app");
  if (base.protocol !== "https:" && base.hostname !== "localhost" && base.hostname !== "127.0.0.1") {
    throw new Error("PRO_SITE_URL must use HTTPS.");
  }
  const url = new URL("/image-to-multicolor-3mf/", base);
  url.searchParams.set("checkout", taskId);
  return url.toString();
}
