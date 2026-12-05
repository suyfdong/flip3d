"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchProConfig } from "@/lib/pro/client";
import type { ProCurrency, PublicProConfig } from "@/lib/pro/config";

function formatPrice(amount: string, currency: ProCurrency): string {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(Number(amount));
}

export default function MulticolorPricingCard() {
  const [config, setConfig] = useState<PublicProConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchProConfig()
      .then((value) => { if (active) setConfig(value); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const prices = config?.enabled
    ? (Object.entries(config.prices) as Array<[ProCurrency, string]>).filter(([, amount]) => amount)
    : [];

  return (
    <section className="rounded-2xl border border-blue-200 bg-blue-50/50 p-6 sm:p-8 dark:border-blue-900 dark:bg-blue-950/20">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-600 dark:text-cyan-400">Multicolor print project</p>
          <h2 className="mt-2 text-2xl font-semibold">One image. Both complete exports.</h2>
        </div>
        <div className="text-right">
          {loading ? (
            <p className="text-sm text-zinc-500">Checking current price…</p>
          ) : failed ? (
            <><p className="text-lg font-semibold">Price unavailable</p><p className="text-sm text-zinc-500">Please reload to try again</p></>
          ) : prices.length > 0 ? (
            prices.map(([currency, amount]) => <p key={currency} className="text-2xl font-bold">{formatPrice(amount, currency)} <span className="text-sm font-normal text-zinc-500">{currency}</span></p>)
          ) : (
            <><p className="text-2xl font-bold">Free</p><p className="text-sm text-zinc-500">during Early Access</p></>
          )}
        </div>
      </div>
      <ul className="mt-6 grid gap-3 text-sm text-zinc-700 sm:grid-cols-2 dark:text-zinc-300">
        <li>Real 2–4 colour geometry preview</li>
        <li>Numbered, aligned AMS-ready 3MF parts</li>
        <li>Aligned STL files, SVG and DXF in one ZIP</li>
        <li>Base, nozzle cleanup and optional keyring hole</li>
        <li>One-time payment, no Flip3D account</li>
        <li>Order ID and email recovery</li>
      </ul>
      <p className="mt-5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
        Preview is always free. {failed ? "The current price could not be loaded, so checkout and paid downloads are temporarily unavailable. Reload this page to try again." : prices.length > 0 ? "One payment unlocks both exports for the current image project; it is not a subscription." : "Exports are free while print quality is being tested. Any future paid export will show its price before checkout."}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Link href="/image-to-multicolor-3mf/" className="rounded-lg bg-gradient-to-r from-blue-500 to-cyan-500 px-5 py-2.5 text-sm font-medium text-white hover:opacity-90">
          Create a multicolor project
        </Link>
        <Link href="/terms/#payments" className="text-sm text-blue-600 hover:underline dark:text-blue-400">Payment and refund terms</Link>
      </div>
      {config?.environment === "test" && <p className="mt-3 text-xs font-medium text-amber-700 dark:text-amber-300">Checkout is currently in test mode; no real charge is made.</p>}
    </section>
  );
}
