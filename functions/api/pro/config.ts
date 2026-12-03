import { getPublicProConfig, type ProEnv } from "../../../lib/pro/config";
import { json } from "../../../lib/pro/http";

export async function onRequestGet({ env }: { env: ProEnv }): Promise<Response> {
  try {
    return json(getPublicProConfig(env));
  } catch {
    return json({ error: "Payments are temporarily unavailable." }, 503);
  }
}
