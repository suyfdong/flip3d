"use client";

import { useState } from "react";
import Link from "next/link";
import type { ProCurrency, PublicProConfig } from "@/lib/pro/config";

type Props = {
  config: PublicProConfig | null;
  unlocked: boolean;
  busy: boolean;
  message: string | null;
  orderId: string | null;
  ready: boolean;
  compact?: boolean;
  onCheckout: (currency: ProCurrency) => void;
  onRecover: (orderId: string, email: string) => Promise<void>;
};

function priceLabel(amount: string, currency: ProCurrency): string {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(Number(amount));
}

export default function MulticolorPayment({
  config,
  unlocked,
  busy,
  message,
  orderId,
  ready,
  compact = false,
  onCheckout,
  onRecover,
}: Props) {
  const currencies = config?.enabled
    ? (Object.keys(config.prices) as ProCurrency[]).filter((currency) => config.prices[currency])
    : [];
  const [currency, setCurrency] = useState<ProCurrency>("USD");
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const selectedCurrency = currencies.includes(currency) ? currency : currencies[0];

  const recover = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRecovering(true);
    setRecoveryError(null);
    const data = new FormData(event.currentTarget);
    try {
      await onRecover(String(data.get("orderId") || ""), String(data.get("email") || ""));
      setRecoveryOpen(false);
    } catch (error) {
      setRecoveryError(error instanceof Error ? error.message : "Purchase recovery failed.");
    } finally {
      setRecovering(false);
    }
  };

  if (!config?.enabled) return null;

  return (
    <>
      {compact ? (
        <button type="button" onClick={() => setRecoveryOpen(true)} className="text-sm text-blue-600 hover:underline dark:text-blue-400">
          Already purchased? Restore access
        </button>
      ) : (
        <section aria-label="Multicolor Pro checkout" className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900 dark:bg-blue-950/20">
          {unlocked ? (
            <div>
              <p className="text-sm font-semibold text-blue-900 dark:text-blue-100">This project is unlocked</p>
              <p className="mt-1 text-xs leading-relaxed text-blue-800 dark:text-blue-200">Download the AMS 3MF and full print bundle above.</p>
              {orderId && <p className="mt-2 break-all font-mono text-xs text-blue-700 dark:text-blue-300">Order: {orderId}</p>}
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">Unlock this print project</h2>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">One payment for this image and its settings. No subscription.</p>
                </div>
                {selectedCurrency && <span className="shrink-0 text-lg font-bold">{priceLabel(config.prices[selectedCurrency]!, selectedCurrency)}</span>}
              </div>
              {currencies.length > 1 && (
                <div className="mt-3 flex gap-2" aria-label="Payment currency">
                  {currencies.map((item) => (
                    <button
                      type="button"
                      key={item}
                      onClick={() => setCurrency(item)}
                      aria-pressed={selectedCurrency === item}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium ${selectedCurrency === item ? "border-blue-500 bg-white text-blue-700 dark:bg-zinc-900 dark:text-blue-300" : "border-zinc-300 text-zinc-500 dark:border-zinc-700"}`}
                    >
                      {item === "USD" ? "USD · Card" : "CNY · 微信 / 支付宝"}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => selectedCurrency && onCheckout(selectedCurrency)}
                disabled={busy || !ready || !selectedCurrency}
                className="mt-3 w-full rounded-lg bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busy ? "Saving project and opening checkout…" : ready ? "Continue to secure checkout" : "Preparing print preview…"}
              </button>
              <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                Your image stays on this device. Waffo handles payment. See the <Link href="/terms/#payments" className="underline">payment and refund terms</Link>.
              </p>
              {config.environment === "test" && <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">Test checkout — no real charge.</p>}
            </>
          )}
          {message && <p role="status" className="mt-3 text-xs leading-relaxed text-blue-800 dark:text-blue-200">{message}</p>}
          {!unlocked && (
            <button type="button" onClick={() => setRecoveryOpen(true)} className="mt-3 text-xs text-blue-600 hover:underline dark:text-blue-400">
              Restore a previous purchase
            </button>
          )}
        </section>
      )}

      {recoveryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setRecoveryOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="recovery-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="recovery-title" className="text-xl font-semibold">Restore a purchase</h2>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">Enter the order ID and checkout email. On another device, select the original image again after access is restored.</p>
              </div>
              <button type="button" onClick={() => setRecoveryOpen(false)} aria-label="Close purchase recovery" className="rounded-lg px-2 py-1 text-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">×</button>
            </div>
            <form onSubmit={(event) => void recover(event)} className="mt-5 space-y-4">
              <label className="block text-sm font-medium">
                Order ID
                <input name="orderId" required placeholder="ORD_…" autoFocus className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              <label className="block text-sm font-medium">
                Checkout email
                <input name="email" type="email" required autoComplete="email" className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              {recoveryError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{recoveryError}</p>}
              <button type="submit" disabled={recovering} className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50">
                {recovering ? "Checking purchase…" : "Restore access"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
