import { verifyWebhook, type WebhookEvent, type WebhookEventData } from "@waffo/pancake-ts";
import { getServerProConfig, type ProEnv } from "../../../lib/pro/config";
import { json } from "../../../lib/pro/http";
import { processWaffoEvent } from "../../../lib/pro/orders";

export async function onRequestPost({ request, env }: { request: Request; env: ProEnv }): Promise<Response> {
  let config: ReturnType<typeof getServerProConfig>;
  try {
    config = getServerProConfig(env);
  } catch {
    return json({ error: "Webhook is temporarily unavailable." }, 503);
  }
  if (!config) return json({ error: "Not found." }, 404);
  const raw = await request.text();
  if (!raw || new TextEncoder().encode(raw).byteLength > 64 * 1024) {
    return json({ error: "Invalid payload." }, 400);
  }

  let event: WebhookEvent<WebhookEventData>;
  try {
    event = verifyWebhook<WebhookEventData>(
      raw,
      request.headers.get("x-waffo-signature"),
      { environment: config.environment, publicKey: env.WAFFO_WEBHOOK_PUBLIC_KEY },
    );
  } catch {
    return json({ error: "Invalid webhook signature." }, 400);
  }

  try {
    const result = await processWaffoEvent(config.kv, event, {
      storeId: config.storeId,
      environment: config.environment,
    });
    return json({ ok: true, result });
  } catch (error) {
    if (error instanceof Error && error.message === "Webhook store or environment mismatch.") {
      return json({ error: "Webhook environment mismatch." }, 400);
    }
    return json({ error: "Webhook storage failed; retry the delivery." }, 500);
  }
}
