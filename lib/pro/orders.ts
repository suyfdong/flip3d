import type { WebhookEvent, WebhookEventData } from "@waffo/pancake-ts";
import { isProTaskId, normalizeProEmail, type ProCurrency, type ProEnvironment, type ProKv } from "./config";

export type PendingCheckout = {
  taskId: string;
  productId: string;
  currency: ProCurrency;
  sessionId: string;
  createdAt: string;
};

export type OrderEntitlement = {
  taskId: string;
  orderId: string;
  buyerEmail: string;
  currency: string;
  amount: string;
  status: "paid" | "refunded";
  paidAt: string;
  refundedAt?: string;
};

type WaffoEvent = WebhookEvent<WebhookEventData>;

const pendingKey = (taskId: string) => `checkout:${taskId}`;
const entitlementKey = (taskId: string) => `entitlement:${taskId}`;
const orderKey = (orderId: string) => `order:${orderId}`;
const eventKey = (event: WaffoEvent) => `event:${event.mode}:${event.storeId}:${event.eventType}:${event.eventId}`;

async function readJson<T>(kv: ProKv, key: string): Promise<T | null> {
  const value = await kv.get(key);
  return value ? JSON.parse(value) as T : null;
}

export async function savePendingCheckout(kv: ProKv, checkout: PendingCheckout): Promise<void> {
  await kv.put(pendingKey(checkout.taskId), JSON.stringify(checkout), { expirationTtl: 7 * 24 * 60 * 60 });
}

export async function getEntitlement(kv: ProKv, taskId: string): Promise<OrderEntitlement | null> {
  return readJson<OrderEntitlement>(kv, entitlementKey(taskId));
}

export async function recoverEntitlement(
  kv: ProKv,
  orderId: string,
  email: string,
): Promise<OrderEntitlement | null> {
  const order = await readJson<OrderEntitlement>(kv, orderKey(orderId));
  if (!order || order.buyerEmail !== normalizeProEmail(email)) return null;
  return order;
}

export async function processWaffoEvent(
  kv: ProKv,
  event: WaffoEvent,
  expected: { storeId: string; environment: ProEnvironment },
): Promise<"paid" | "refunded" | "duplicate" | "ignored"> {
  if (event.storeId !== expected.storeId || event.mode !== expected.environment) {
    throw new Error("Webhook store or environment mismatch.");
  }
  const dedupeKey = eventKey(event);
  if (await kv.get(dedupeKey)) return "duplicate";
  if (event.eventType !== "order.completed" && event.eventType !== "refund.succeeded") {
    return "ignored";
  }

  const taskId = event.data.orderMerchantExternalId;
  if (!isProTaskId(taskId)) return "ignored";
  if (event.data.orderMetadata?.taskId && event.data.orderMetadata.taskId !== taskId) return "ignored";

  if (event.eventType === "order.completed") {
    if (event.data.orderStatus !== "completed" || event.data.paymentStatus !== "succeeded") return "ignored";
    const pending = await readJson<PendingCheckout>(kv, pendingKey(taskId));
    const buyerEmail = normalizeProEmail(event.data.buyerEmail);
    if (!pending || !buyerEmail || pending.currency !== event.data.currency) return "ignored";
    const existing = await getEntitlement(kv, taskId);
    if (existing && existing.orderId !== event.data.orderId) return "ignored";
    const order: OrderEntitlement = {
      taskId,
      orderId: event.data.orderId,
      buyerEmail,
      currency: event.data.currency,
      amount: event.data.chargedAmount ?? event.data.amount,
      status: "paid",
      paidAt: event.data.paymentTimestamp ?? event.timestamp,
    };
    await kv.put(entitlementKey(taskId), JSON.stringify(order));
    await kv.put(orderKey(order.orderId), JSON.stringify(order));
    await kv.put(dedupeKey, event.id);
    return "paid";
  }

  const existing = await getEntitlement(kv, taskId);
  if (!existing || existing.orderId !== event.data.orderId) return "ignored";
  const refunded: OrderEntitlement = {
    ...existing,
    status: "refunded",
    refundedAt: event.data.paymentTimestamp ?? event.timestamp,
  };
  await kv.put(entitlementKey(taskId), JSON.stringify(refunded));
  await kv.put(orderKey(refunded.orderId), JSON.stringify(refunded));
  await kv.put(dedupeKey, event.id);
  return "refunded";
}
