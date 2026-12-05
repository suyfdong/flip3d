import type { WebhookEvent, WebhookEventData } from "@waffo/pancake-ts";

const PAST_TOLERANCE_MS = 45 * 60 * 1000;
const FUTURE_TOLERANCE_MS = 60 * 1000;

function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function publicKeyDer(raw: string): Uint8Array<ArrayBuffer> {
  const pem = raw.replace(/\\n/g, "\n").replace(/\r\n/g, "\n").trim();
  const base64 = pem
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");
  if (!base64 || !/^[A-Za-z0-9+/]+=*$/.test(base64)) throw new Error("Invalid webhook public key.");
  return decodeBase64(base64);
}

export async function verifyWaffoWebhook(raw: string, header: string | null, publicKey: string): Promise<WebhookEvent<WebhookEventData>> {
  if (!header) throw new Error("Missing webhook signature.");
  const parts = new Map(header.split(",").map((part) => {
    const [key, ...value] = part.split("=");
    return [key.trim(), value.join("=").trim()] as [string, string];
  }));
  const timestamp = parts.get("t");
  const signature = parts.get("v1");
  if (!timestamp || !signature) throw new Error("Malformed webhook signature.");
  const timestampMs = Number(timestamp);
  if (!Number.isFinite(timestampMs)) throw new Error("Invalid webhook timestamp.");
  const age = Date.now() - timestampMs;
  if (age > PAST_TOLERANCE_MS || age < -FUTURE_TOLERANCE_MS) throw new Error("Webhook timestamp outside tolerance window.");

  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;
  const key = await crypto.subtle.importKey("spki", publicKeyDer(publicKey), algorithm, false, ["verify"]);
  const valid = await crypto.subtle.verify(
    algorithm.name,
    key,
    decodeBase64(signature),
    new TextEncoder().encode(`${timestamp}.${raw}`),
  );
  if (!valid) throw new Error("Invalid webhook signature.");
  return JSON.parse(raw) as WebhookEvent<WebhookEventData>;
}
