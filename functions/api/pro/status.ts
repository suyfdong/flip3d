import { getServerProConfig, isProTaskId, type ProEnv } from "../../../lib/pro/config";
import { json } from "../../../lib/pro/http";
import { getEntitlement } from "../../../lib/pro/orders";

export async function onRequestGet({ request, env }: { request: Request; env: ProEnv }): Promise<Response> {
  try {
    const config = getServerProConfig(env);
    if (!config) return json({ error: "Payment status is not available." }, 404);
    const taskId = new URL(request.url).searchParams.get("taskId");
    if (!isProTaskId(taskId)) return json({ error: "Invalid task." }, 400);
    const entitlement = await getEntitlement(config.kv, taskId);
    if (!entitlement) return json({ status: "pending" });
    return json({ status: entitlement.status, orderId: entitlement.orderId });
  } catch {
    return json({ error: "Payment status is temporarily unavailable." }, 503);
  }
}
