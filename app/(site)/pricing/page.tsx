import type { Metadata } from "next";
import Link from "next/link";
import MulticolorPricingCard from "@/components/MulticolorPricingCard";
import { breadcrumbSchema } from "@/lib/schema";
import { SITE_URL } from "@/lib/seo";

const URL = `${SITE_URL}/pricing/`;
const title = "Pricing — Free Local 3D Tools and Multicolor Print Projects";
const description = "Flip3D core converters, viewers and previews are free. See the current price for a one-time multicolor print project unlock, with no subscription or account.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: URL },
  openGraph: { title, description, url: URL, siteName: "Flip3D", locale: "en_US", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

export default function PricingPage() {
  return (
    <article className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema([
          { name: "Flip3D", url: `${SITE_URL}/` },
          { name: "Pricing", url: URL },
        ])) }}
      />
      <header className="mb-9 text-center">
        <p className="mb-3 text-sm font-medium uppercase tracking-wide text-blue-600 dark:text-blue-400">Pricing</p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Free tools. Pay only for a complete print project.</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
          Conversion, viewing, repair, editing and multicolor preview run locally in your browser. There is no Flip3D subscription or account.
        </p>
      </header>

      <MulticolorPricingCard />

      <section className="mt-8 grid gap-5 sm:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800">
          <h2 className="font-semibold">Core tools stay free</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">Use the format converters, viewers, single-colour image tools, repair and editing workflows without a purchase. Paid multicolor exports do not introduce upload-based processing or watermarks.</p>
          <Link href="/converters/" className="mt-3 inline-block text-sm text-blue-600 hover:underline dark:text-blue-400">Browse all tools</Link>
        </div>
        <div className="rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800">
          <h2 className="font-semibold">Local files, recoverable purchases</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">Waffo handles optional checkout. Flip3D stores order details for delivery, never your image or model. Recover paid access with the order ID and checkout email, then reselect the original image if you changed devices.</p>
          <Link href="/privacy/#payments" className="mt-3 inline-block text-sm text-blue-600 hover:underline dark:text-blue-400">Payment privacy details</Link>
        </div>
      </section>
    </article>
  );
}
