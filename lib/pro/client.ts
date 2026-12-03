import type { ProCurrency, PublicProConfig } from "./config";

export type ProPaymentStatus = {
  status: "pending" | "paid" | "refunded";
  orderId?: string;
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) throw new Error(data?.error || "The payment service could not be reached.");
  return data as T;
}

export function fetchProConfig(): Promise<PublicProConfig> {
  return request<PublicProConfig>("/api/pro/config");
}

export function fetchProStatus(taskId: string): Promise<ProPaymentStatus> {
  return request<ProPaymentStatus>(`/api/pro/status?taskId=${encodeURIComponent(taskId)}`);
}

export function createProCheckout(taskId: string, currency: ProCurrency): Promise<{ checkoutUrl: string }> {
  return request<{ checkoutUrl: string }>("/api/pro/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      taskId,
      currency,
      language: navigator.language.toLowerCase().startsWith("zh") ? "zh-Hans" : "en",
    }),
  });
}

export function recoverProPurchase(orderId: string, email: string): Promise<{ taskId: string; status: "paid" | "refunded" }> {
  return request<{ taskId: string; status: "paid" | "refunded" }>("/api/pro/recover", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId, email }),
  });
}
