import { WaffoPancake, WaffoPancakeError } from "@waffo/pancake-ts";
import { getServerProConfig, isProTaskId, proSuccessUrl, type ProCurrency, type ProEnv } from "../../../lib/pro/config";
import { json, readJson } from "../../../lib/pro/http";
import { savePendingCheckout } from "../../../lib/pro/orders";

export async function onRequestPost({ request, env }: { request: Request; env: ProEnv }): Promise<Response> {
  let stage = "configuration";
  try {
    const config = getServerProConfig(env);
    if (!config) return json({ error: "Checkout is not available." }, 404);
    stage = "request";
    const body = await readJson(request);
    const taskId = body.taskId;
    const currency = body.currency as ProCurrency;
    if (!isProTaskId(taskId) || (currency !== "USD" && currency !== "CNY") || !config.prices[currency]) {
      return json({ error: "Choose a supported currency and try again." }, 400);
    }
    const language = body.language === "zh-Hans" ? "zh-Hans" : "en";
    stage = "waffo";
    const client = new WaffoPancake({
      merchantId: config.merchantId,
      privateKey: config.privateKey,
      fetch: async (input, init) => {
        stage = "network";
        const response = await globalThis.fetch(input, init);
        stage = "waffo-response";
        return response;
      },
    });
    const session = await client.checkout.anonymous.create({
      productId: config.productId,
      currency,
      orderMerchantExternalId: taskId,
      metadata: { taskId },
      successUrl: proSuccessUrl(env, taskId),
      language,
      expiresInSeconds: 86400,
    }, { idempotencyKey: taskId });
    stage = "storage";
    await savePendingCheckout(config.kv, {
      taskId,
      productId: config.productId,
      currency,
      sessionId: session.sessionId,
      createdAt: new Date().toISOString(),
    });
    return json({ checkoutUrl: session.checkoutUrl, expiresAt: session.expiresAt });
  } catch (error) {
    const reason = error instanceof Error && error.message.startsWith("Private key ") ? "private-key-format" : "other";
    const errorCode = error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : null;
    console.error("Multicolor checkout failed", JSON.stringify({
      stage,
      errorType: error instanceof Error ? error.name : "unknown",
      reason,
      errorCode,
      waffoStatus: error instanceof WaffoPancakeError ? error.status : null,
      waffoLayers: error instanceof WaffoPancakeError ? error.errors.map((item) => item.layer) : [],
    }));
    if (error instanceof SyntaxError || (error instanceof Error && ["Request is too large.", "Invalid JSON body."].includes(error.message))) {
      return json({ error: "Invalid checkout request." }, 400);
    }
    if (error instanceof WaffoPancakeError) {
      return json({ error: "Waffo could not create the checkout. Please try again." }, error.status >= 500 ? 502 : 400);
    }
    return json({ error: "Checkout is temporarily unavailable.", diagnostic: { stage, reason, errorCode } }, 503);
  }
}
