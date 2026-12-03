import type { Metadata } from "next";
import Link from "next/link";
import { SITE_URL } from "@/lib/seo";
import { CONTACT_EMAIL, GITHUB_ISSUES_URL } from "@/lib/contact";

const URL = `${SITE_URL}/terms/`;
const LAST_UPDATED = "December 3, 2026";

export const metadata: Metadata = {
  title: "Terms of Service — Flip3D",
  description:
    "Plain-English terms for Flip3D's free local tools and optional paid print exports, including delivery, payment recovery and refunds.",
  alternates: { canonical: URL },
  openGraph: {
    title: "Flip3D Terms of Service",
    description:
      "Plain-English terms for Flip3D's free tools and optional paid exports.",
    url: URL,
    siteName: "Flip3D",
    type: "website",
  },
};

export default function TermsPage() {
  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <header className="mb-10">
        <p className="text-sm font-medium text-blue-600 dark:text-blue-400 uppercase tracking-wide mb-3">
          Legal
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-4">
          Terms of Service
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Last updated: {LAST_UPDATED}
        </p>
      </header>

      <section className="space-y-5 text-zinc-700 dark:text-zinc-300 leading-relaxed">
        <div className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 p-5">
          <p className="font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
            TL;DR
          </p>
          <p className="text-sm">
            Flip3D&apos;s core tools are free; optional complete print exports
            may require a one-time payment. Everything is provided as-is. Use it
            for anything legal, inspect generated geometry before printing, and
            keep backups of important files.
          </p>
        </div>

        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-8 mb-3">
          1. The service
        </h2>
        <p>
          Flip3D converts, views and prepares images and 3D files in your
          browser. Core tools are free, and some complete project exports may
          be offered as one-time purchases. By using the site, you agree to
          these terms. If you don&apos;t agree, please don&apos;t use the site.
        </p>

        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-8 mb-3">
          2. Provided as-is
        </h2>
        <p>
          Flip3D is provided <strong>as-is, without warranty of any kind</strong>.
          We make no guarantees about uptime, accuracy of conversions,
          preservation of metadata, or fitness for any particular purpose.
          File format conversions can be lossy by nature — always verify
          critical outputs and keep originals.
        </p>

        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-8 mb-3">
          3. Acceptable use
        </h2>
        <p>
          You agree not to use Flip3D to:
        </p>
        <ul className="list-disc pl-6 space-y-1">
          <li>Process files you don&apos;t have rights to convert or distribute</li>
          <li>Attempt to overload, attack, or reverse-engineer infrastructure</li>
          <li>Violate any applicable law in your jurisdiction</li>
        </ul>
        <p>
          File processing is local to your browser. Payment endpoints handle
          only checkout and order delivery data; do not attempt to overload or
          abuse them.
        </p>

        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-8 mb-3">
          4. Your content
        </h2>
        <p>
          Your images and 3D files are yours. Flip3D never receives them or
          transfers them anywhere. You retain all rights to anything you
          create, convert, or download. A payment grants export access to the
          associated project; it does not transfer ownership of your content.
        </p>

        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-8 mb-3">
          5. Limitation of liability
        </h2>
        <p>
          To the maximum extent permitted by law, Flip3D and its operators are
          not liable for any direct, indirect, incidental, or consequential
          damages arising from your use of the service. This includes data
          loss, file corruption, lost time, or any other harm.
        </p>

        <h2
          id="advertising"
          className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-8 mb-3 scroll-mt-20"
        >
          6. Ads and affiliate links
        </h2>
        <p>
          Flip3D&apos;s core tools are free, supported by advertising, affiliate
          commissions and optional paid projects. Ads are served by third parties (Google AdSense and
          Adsterra); we don&apos;t choose individual ads and don&apos;t endorse
          the products in them. Some links to retailers, such as the Bambu Lab
          store, are affiliate links and are labeled as such: if you buy
          after clicking one, we may earn a commission at no extra cost to
          you. Affiliate relationships never change what our tools do or what
          our reference pages recommend. Details on cookies are in the{" "}
          <Link
            href="/privacy/"
            className="text-blue-600 dark:text-blue-400 underline hover:no-underline"
          >
            Privacy Policy
          </Link>
          .
        </p>

        <h2 id="payments" className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-8 mb-3 scroll-mt-20">
          7. Paid project exports, delivery and refunds
        </h2>
        <p>
          A paid multicolor purchase unlocks both the AMS 3MF and full print
          bundle for one image project and its settings. It is a one-time
          charge, not a subscription. The price and currency are shown before
          you continue to checkout. Waffo Pancake acts as merchant of record
          and handles payment, applicable taxes and payment-provider rules.
        </p>
        <p>
          Your image and generated files remain local. Before checkout, the
          browser stores the project in IndexedDB so it can be restored after
          payment. Paid access is granted only after our server receives a
          verified payment event; returning to the success URL alone is not
          sufficient. If payment fails, no paid access is granted and you can
          retry without rebuilding the project.
        </p>
        <p>
          Keep the order ID and checkout email for recovery. On the same device,
          recovery can restore the saved image and settings. On another device
          or after clearing site data, it restores export access but you must
          select the original image again. Do not share your order details.
        </p>
        <p>
          If you paid but cannot access the files, contact us with the order ID
          so we can restore delivery. Duplicate charges and payments for which
          delivery cannot be restored will be refunded after verification.
          Other refund requests are reviewed case by case, and nothing here
          limits rights that applicable consumer law gives you. A completed
          refund revokes the corresponding paid export access. Always inspect
          the preview and sliced layers; a purchase does not guarantee a
          successful physical print on every printer or material.
        </p>

        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-8 mb-3">
          8. Open source
        </h2>
        <p>
          The Flip3D web application source code is available on{" "}
          <a
            href="https://github.com/suyfdong/flip3d"
            target="_blank"
            rel="noopener"
            className="text-blue-600 dark:text-blue-400 underline hover:no-underline"
          >
            GitHub
          </a>
          . You&apos;re free to fork it, learn from it, or contribute. The
          &quot;Flip3D&quot; name and branding remain ours.
        </p>

        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-8 mb-3">
          9. Changes
        </h2>
        <p>
          We may update these terms occasionally. Material changes will bump
          the &quot;Last updated&quot; date above. Continued use of the site
          after changes means you accept the new terms.
        </p>

        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-8 mb-3">
          10. Contact
        </h2>
        <p>
          Questions: email{" "}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="text-blue-600 dark:text-blue-400 underline hover:no-underline"
          >
            {CONTACT_EMAIL}
          </a>
          , or open an issue on{" "}
          <a
            href={GITHUB_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 dark:text-blue-400 underline hover:no-underline"
          >
            GitHub
          </a>
          .
        </p>

        <p className="text-sm text-zinc-500 dark:text-zinc-500 pt-6 border-t border-zinc-200 dark:border-zinc-800 mt-8">
          See also: <Link href="/privacy/" className="text-blue-600 dark:text-blue-400 underline hover:no-underline">Privacy Policy</Link>
        </p>
      </section>
    </article>
  );
}
