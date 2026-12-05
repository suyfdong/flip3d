import { createPrivateKey } from "node:crypto";
import { WaffoPancakeError, type ApiError } from "@waffo/pancake-ts";
import type { ProCurrency } from "./config";

type CheckoutConfig = {
  merchantId: string;
  privateKey: string;
  productId: string;
};

type CheckoutParams = {
  taskId: string;
  currency: ProCurrency;
  successUrl: string;
  language: "en" | "zh-Hans";
};

type CheckoutEnvelope = {
  data: {
    sessionId: string;
    checkoutUrl: string;
    expiresAt: string;
  } | null;
  errors?: ApiError[];
};

function normalizePrivateKey(raw: string): string {
  const pem = raw.replace(/\\n/g, "\n").replace(/\r\n/g, "\n").trim();
  const pkcs1 = pem.includes("-----BEGIN RSA PRIVATE KEY-----");
  const hasHeader = pkcs1 || pem.includes("-----BEGIN PRIVATE KEY-----");
  if (!hasHeader) {
    if (!/^[A-Za-z0-9+/]+=*$/.test(pem.replace(/\s+/g, ""))) {
      throw new Error("Private key is not valid PEM or base64.");
    }
    const wrapped = pem.replace(/\s+/g, "").match(/.{1,64}/g)?.join("\n");
    return `-----BEGIN PRIVATE KEY-----\n${wrapped}\n-----END PRIVATE KEY-----`;
  }
  const base64 = pem
    .replace(/-----BEGIN (?:RSA )?PRIVATE KEY-----/g, "")
    .replace(/-----END (?:RSA )?PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  if (!base64) throw new Error("Private key contains PEM headers but no key data.");
  const header = pkcs1 ? "-----BEGIN RSA PRIVATE KEY-----" : "-----BEGIN PRIVATE KEY-----";
  const footer = pkcs1 ? "-----END RSA PRIVATE KEY-----" : "-----END PRIVATE KEY-----";
  return `${header}\n${base64.match(/.{1,64}/g)?.join("\n")}\n${footer}`;
}

function toBase64(value: ArrayBuffer): string {
  const bytes = new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function signRequest(path: string, timestamp: string, body: string, privateKey: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = createPrivateKey(normalizePrivateKey(privateKey));
  const jwk = key.export({ format: "jwk" });
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;
  const signingKey = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["sign"]);
  const bodyHash = await crypto.subtle.digest("SHA-256", encoder.encode(body));
  const canonicalRequest = `POST\n${path}\n${timestamp}\n${toBase64(bodyHash)}`;
  const signature = await crypto.subtle.sign(algorithm.name, signingKey, encoder.encode(canonicalRequest));
  return toBase64(signature);
}

export async function createWaffoCheckout(config: CheckoutConfig, params: CheckoutParams) {
  const path = "/v1/actions/checkout/create-session";
  const body = JSON.stringify({
    productId: config.productId,
    currency: params.currency,
    orderMerchantExternalId: params.taskId,
    metadata: { taskId: params.taskId },
    successUrl: params.successUrl,
    language: params.language,
    expiresInSeconds: 86400,
  });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = await signRequest(path, timestamp, body, config.privateKey);
  const response = await fetch(`https://api.waffo.ai${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Merchant-Id": config.merchantId,
      "X-Timestamp": timestamp,
      "X-Signature": signature,
      "X-Idempotency-Key": params.taskId,
    },
    body,
  });
  const envelope = await response.json() as CheckoutEnvelope;
  if (!response.ok || envelope.errors?.length) {
    throw new WaffoPancakeError(response.status, envelope.errors ?? []);
  }
  if (!envelope.data) throw new Error("Waffo returned no checkout session.");
  return envelope.data;
}
