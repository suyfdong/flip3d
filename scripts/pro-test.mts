import { createHash, createSign, generateKeyPairSync, verify as verifySignature } from "node:crypto";
import type { WebhookEvent, WebhookEventData } from "@waffo/pancake-ts";
import { getPublicProConfig, getServerProConfig, isProTaskId, normalizeProEmail, proSuccessUrl, type ProEnv, type ProKv } from "@/lib/pro/config";
import { getEntitlement, processWaffoEvent, recoverEntitlement, savePendingCheckout } from "@/lib/pro/orders";
import { onRequestGet as statusRoute } from "@/functions/api/pro/status";
import { onRequestPost as recoverRoute } from "@/functions/api/pro/recover";
import { onRequestPost as checkoutRoute } from "@/functions/api/pro/checkout";
import { onRequestPost as webhookRoute } from "@/functions/api/webhooks/waffo";

let pass = 0;
let fail = 0;
function check(name: string, condition: boolean) {
  if (condition) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ FAIL: ${name}`); }
}

class MemoryKv implements ProKv {
  values = new Map<string, string>();
  async get(key: string) { return this.values.get(key) ?? null; }
  async put(key: string, value: string) { this.values.set(key, value); }
}

const kv = new MemoryKv();
const env: ProEnv = {
  PRO_ORDERS: kv,
  PRO_MULTICOLOR_ENABLED: "true",
  PRO_MULTICOLOR_PRICE_USD: "6.99",
  PRO_MULTICOLOR_PRICE_CNY: "49.00",
  WAFFO_ENVIRONMENT: "test",
  WAFFO_MERCHANT_ID: "MER_test",
  WAFFO_PRIVATE_KEY: "server-only",
  WAFFO_WEBHOOK_PUBLIC_KEY: "test-public-key",
  WAFFO_STORE_ID: "STO_test",
  WAFFO_MULTICOLOR_PRODUCT_ID: "PROD_test",
};
const taskId = "mc_123e4567-e89b-42d3-a456-426614174000";
const orderId = "ORD_5dXBtmF2HLlHfbPNm0Wcnz";

function paymentEvent(overrides: Partial<WebhookEventData> = {}): WebhookEvent<WebhookEventData> {
  return {
    id: "delivery-1",
    eventId: "PAY_6eYCunG3IMmIgcQOnaXdoA",
    eventType: "order.completed",
    timestamp: "2026-12-03T08:30:00.000Z",
    storeId: "STO_test",
    storeName: "Flip3D",
    mode: "test",
    data: {
      orderId,
      orderStatus: "completed",
      paymentStatus: "succeeded",
      buyerEmail: "Buyer@Example.com",
      currency: "USD",
      amount: "6.99",
      chargedAmount: "6.99",
      taxAmount: "0",
      productName: "Multicolor print unlock",
      orderMerchantExternalId: taskId,
      orderMetadata: { taskId },
      ...overrides,
    },
  };
}

console.log("configuration and identifiers");
{
  check("valid UUID-backed task ID", isProTaskId(taskId));
  check("invalid task ID rejected", !isProTaskId("mc_admin"));
  check("recovery email normalized", normalizeProEmail(" Buyer@Example.COM ") === "buyer@example.com");
  check("invalid email rejected", normalizeProEmail("not-an-email") === null);
  const config = getPublicProConfig(env);
  check("public config exposes prices but no credentials", config.enabled && config.prices.USD === "6.99" && !("privateKey" in config));
  check("disabled payments need no credentials", getServerProConfig({ PRO_MULTICOLOR_ENABLED: "false" }) === null);
  let invalid = false;
  try { getServerProConfig({ ...env, WAFFO_PRIVATE_KEY: undefined }); } catch { invalid = true; }
  check("enabled but incomplete configuration fails closed", invalid);
  const success = new URL(proSuccessUrl({ ...env, PRO_SITE_URL: "http://localhost:8788" }, taskId));
  check("success URL carries only the task reference", success.origin === "http://localhost:8788" && success.searchParams.get("checkout") === taskId);
}

console.log("paid entitlement and idempotency");
{
  check("unissued task cannot self-unlock", await processWaffoEvent(kv, paymentEvent(), { storeId: "STO_test", environment: "test" }) === "ignored");
  await savePendingCheckout(kv, {
    taskId,
    productId: "PROD_test",
    currency: "USD",
    sessionId: "cs_123",
    createdAt: "2026-12-03T08:00:00.000Z",
  });
  check("completed payment grants access", await processWaffoEvent(kv, paymentEvent(), { storeId: "STO_test", environment: "test" }) === "paid");
  check("replayed payment is a safe duplicate", await processWaffoEvent(kv, paymentEvent(), { storeId: "STO_test", environment: "test" }) === "duplicate");
  const paid = await getEntitlement(kv, taskId);
  check("paid order is bound to task and normalized email", paid?.status === "paid" && paid.orderId === orderId && paid.buyerEmail === "buyer@example.com");
  check("email and order ID recover the task", (await recoverEntitlement(kv, orderId, "BUYER@example.com"))?.taskId === taskId);
  check("wrong email cannot recover the task", await recoverEntitlement(kv, orderId, "other@example.com") === null);
}

console.log("validation and refunds");
{
  const wrongCurrency = { ...paymentEvent({ currency: "CNY" }), eventId: "PAY_otherCurrency" };
  check("currency mismatch is ignored", await processWaffoEvent(kv, wrongCurrency, { storeId: "STO_test", environment: "test" }) === "ignored");
  const otherTask = "mc_123e4567-e89b-42d3-a456-426614174001";
  const mismatch = { ...paymentEvent({ orderMerchantExternalId: otherTask, orderMetadata: { taskId: "mc_mismatch" } }), eventId: "PAY_metadataMismatch" };
  check("metadata mismatch is ignored", await processWaffoEvent(kv, mismatch, { storeId: "STO_test", environment: "test" }) === "ignored");
  let rejected = false;
  try { await processWaffoEvent(kv, paymentEvent(), { storeId: "STO_other", environment: "test" }); } catch { rejected = true; }
  check("wrong store is rejected", rejected);
  const refund: WebhookEvent<WebhookEventData> = {
    ...paymentEvent(),
    id: "delivery-refund",
    eventId: "REF_4cWAtlE1GKkGebONl9Xbnx",
    eventType: "refund.succeeded",
    data: { ...paymentEvent().data, refundStatus: "succeeded" },
  };
  check("successful refund revokes access", await processWaffoEvent(kv, refund, { storeId: "STO_test", environment: "test" }) === "refunded");
  check("refund is reflected in stored entitlement", (await getEntitlement(kv, taskId))?.status === "refunded");
  check("refund replay is idempotent", await processWaffoEvent(kv, refund, { storeId: "STO_test", environment: "test" }) === "duplicate");
}

console.log("HTTP contracts");
{
  const pending = await statusRoute({ request: new Request(`https://flip3d.app/api/pro/status?taskId=${taskId}`), env });
  const pendingBody = await pending.json() as { status: string };
  check("status endpoint reports server-recorded refund", pending.status === 200 && pendingBody.status === "refunded");
  check("status responses are not cached", pending.headers.get("cache-control") === "no-store");
  const badStatus = await statusRoute({ request: new Request("https://flip3d.app/api/pro/status?taskId=mc_admin"), env });
  check("status endpoint rejects malformed task IDs", badStatus.status === 400);
  const recovery = await recoverRoute({
    request: new Request("https://flip3d.app/api/pro/recover", { method: "POST", body: JSON.stringify({ orderId, email: "buyer@example.com" }) }),
    env,
  });
  check("recovery endpoint returns only task and status", recovery.status === 200 && JSON.stringify(await recovery.json()) === JSON.stringify({ taskId, status: "refunded" }));
  const badRecovery = await recoverRoute({
    request: new Request("https://flip3d.app/api/pro/recover", { method: "POST", body: JSON.stringify({ orderId, email: "wrong@example.com" }) }),
    env,
  });
  check("recovery mismatch returns 404", badRecovery.status === 404);
  const badCurrency = await checkoutRoute({
    request: new Request("https://flip3d.app/api/pro/checkout", { method: "POST", body: JSON.stringify({ taskId, currency: "toString" }) }),
    env,
  });
  check("checkout rejects inherited object properties as currencies", badCurrency.status === 400);
  const badWebhook = await webhookRoute({
    request: new Request("https://flip3d.app/api/webhooks/waffo", { method: "POST", body: JSON.stringify(paymentEvent()), headers: { "x-waffo-signature": "invalid" } }),
    env,
  });
  check("invalid webhook signature returns 400", badWebhook.status === 400);
}

console.log("checkout SDK integration");
{
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  const checkoutTask = "mc_123e4567-e89b-42d3-a456-426614174002";
  const originalFetch = globalThis.fetch;
  const captured: { body: Record<string, unknown> | null; headers: Headers | null } = { body: null, headers: null };
  globalThis.fetch = async (input, init) => {
    captured.body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    captured.headers = new Headers(init?.headers);
    check("checkout calls the official endpoint", String(input) === "https://api.waffo.ai/v1/actions/checkout/create-session");
    return new Response(JSON.stringify({ data: {
      sessionId: "cs_550e8400-e29b-41d4-a716-446655440000",
      checkoutUrl: "https://checkout.waffo.ai/store/flip3d/checkout/cs_550e8400-e29b-41d4-a716-446655440000",
      expiresAt: "2026-12-04T08:00:00.000Z",
    } }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const response = await checkoutRoute({
      request: new Request("https://flip3d.app/api/pro/checkout", {
        method: "POST",
        body: JSON.stringify({ taskId: checkoutTask, currency: "USD", language: "en" }),
      }),
      env: {
        ...env,
        WAFFO_MERCHANT_ID: "MER_2aUyqjCzEIiEcYMKj7TZtw",
        WAFFO_MULTICOLOR_PRODUCT_ID: "PROD_2aUyqjCzEIiEcYMKj7TZtw",
        WAFFO_PRIVATE_KEY: privateKey,
      },
    });
    const responseBody = await response.json() as { checkoutUrl?: string; error?: string };
    if (response.status !== 200) console.log("  checkout error:", response.status, responseBody.error);
    check("checkout route returns the hosted checkout URL", response.status === 200 && Boolean(responseBody.checkoutUrl));
    check("checkout request binds product, task and currency", captured.body?.productId === "PROD_2aUyqjCzEIiEcYMKj7TZtw" && captured.body.orderMerchantExternalId === checkoutTask && captured.body.currency === "USD");
    check("checkout session matches the 24-hour idempotency lifetime", captured.body?.expiresInSeconds === 86400);
    check("request is signed and sends the idempotency key", Boolean(captured.headers?.get("x-signature")) && captured.headers?.get("x-idempotency-key") === checkoutTask);
    const requestBody = JSON.stringify(captured.body);
    const timestamp = captured.headers?.get("x-timestamp") || "";
    const bodyHash = createHash("sha256").update(requestBody).digest("base64");
    const canonical = `POST\n/v1/actions/checkout/create-session\n${timestamp}\n${bodyHash}`;
    const signature = Buffer.from(captured.headers?.get("x-signature") || "", "base64");
    check("Web Crypto RSA-SHA256 signature verifies with the public key", verifySignature("sha256", Buffer.from(canonical), publicKey, signature));
    const status = await statusRoute({ request: new Request(`https://flip3d.app/api/pro/status?taskId=${checkoutTask}`), env });
    check("checkout persists pending delivery before redirect", (await status.json() as { status: string }).status === "pending");
    const escapedKeyTask = "mc_123e4567-e89b-42d3-a456-426614174003";
    const escapedKeyResponse = await checkoutRoute({
      request: new Request("https://flip3d.app/api/pro/checkout", {
        method: "POST",
        body: JSON.stringify({ taskId: escapedKeyTask, currency: "CNY", language: "zh-Hans" }),
      }),
      env: {
        ...env,
        WAFFO_MERCHANT_ID: "MER_2aUyqjCzEIiEcYMKj7TZtw",
        WAFFO_MULTICOLOR_PRODUCT_ID: "PROD_2aUyqjCzEIiEcYMKj7TZtw",
        WAFFO_PRIVATE_KEY: privateKey.replace(/\n/g, "\\n"),
      },
    });
    check("literal escaped newlines in the stored private key are normalized", escapedKeyResponse.status === 200);
    env.WAFFO_WEBHOOK_PUBLIC_KEY = publicKey;
    const rawWebhook = JSON.stringify(paymentEvent());
    const webhookTimestamp = Date.now().toString();
    const signer = createSign("RSA-SHA256");
    signer.update(`${webhookTimestamp}.${rawWebhook}`);
    const signedWebhook = await webhookRoute({
      request: new Request("https://flip3d.app/api/webhooks/waffo", {
        method: "POST",
        body: rawWebhook,
        headers: { "x-waffo-signature": `t=${webhookTimestamp},v1=${signer.sign(privateKey, "base64")}` },
      }),
      env,
    });
    check("Web Crypto webhook verification accepts a real RSA signature", signedWebhook.status === 200);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
