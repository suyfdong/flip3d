import { WaffoPancake, WaffoPancakeError } from "@waffo/pancake-ts";
import { getServerProConfig, isProTaskId, proSuccessUrl, type ProCurrency, type ProEnv } from "../../../lib/pro/config";
import { json, readJson } from "../../../lib/pro/http";
import { savePendingCheckout } from "../../../lib/pro/orders";

export async function onRequestPost({ request, env }: { request: Request; env: ProEnv }): Promise<Response> {
  try {
    const config = getServerProConfig(env);
    if (!config) return json({ error: "Checkout is not available." }, 404);
    const body = await readJson(request);
    const taskId = body.taskId;
    const currency = body.currency as ProCurrency;
    if (!isProTaskId(taskId) || (currency !== "USD" && currency !== "CNY") || !config.prices[currency]) {
      return json({ error: "Choose a supported currency and try again." }, 400);
    }
    const language = body.language === "zh-Hans" ? "zh-Hans" : "en";
    const client = new WaffoPancake({
      merchantId: config.merchantId,
      privateKey: config.privateKey,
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
    await savePendingCheckout(config.kv, {
      taskId,
      productId: config.productId,
      currency,
      sessionId: session.sessionId,
      createdAt: new Date().toISOString(),
    });
    return json({ checkoutUrl: session.checkoutUrl, expiresAt: session.expiresAt });
  } catch (error) {
    if (error instanceof SyntaxError || (error instanceof Error && ["Request is too large.", "Invalid JSON body."].includes(error.message))) {
      return json({ error: "Invalid checkout request." }, 400);
    }
    if (error instanceof WaffoPancakeError) {
      return json({ error: "Waffo could not create the checkout. Please try again." }, error.status >= 500 ? 502 : 400);
    }
    return json({ error: "Checkout is temporarily unavailable." }, 503);
  }
}
