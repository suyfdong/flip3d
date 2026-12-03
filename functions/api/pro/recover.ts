import { getServerProConfig, isProOrderId, normalizeProEmail, type ProEnv } from "../../../lib/pro/config";
import { json, readJson } from "../../../lib/pro/http";
import { recoverEntitlement } from "../../../lib/pro/orders";

export async function onRequestPost({ request, env }: { request: Request; env: ProEnv }): Promise<Response> {
  try {
    const config = getServerProConfig(env);
    if (!config) return json({ error: "Purchase recovery is not available." }, 404);
    const body = await readJson(request);
    const orderId = body.orderId;
    const email = normalizeProEmail(body.email);
    if (!isProOrderId(orderId) || !email) return json({ error: "Enter a valid order ID and email." }, 400);
    const order = await recoverEntitlement(config.kv, orderId, email);
    if (!order) return json({ error: "No matching purchase was found." }, 404);
    return json({ taskId: order.taskId, status: order.status });
  } catch (error) {
    if (error instanceof SyntaxError || (error instanceof Error && ["Request is too large.", "Invalid JSON body."].includes(error.message))) {
      return json({ error: "Invalid recovery request." }, 400);
    }
    return json({ error: "Purchase recovery is temporarily unavailable." }, 503);
  }
}
