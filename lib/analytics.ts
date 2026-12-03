import type { Format } from "./converters";

type GtagFn = (
  command: "event" | "config" | "set" | "js",
  ...args: unknown[]
) => void;

declare global {
  interface Window {
    gtag?: GtagFn;
    dataLayer?: unknown[];
  }
}

function track(event: string, params: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  if (typeof window.gtag === "function") {
    window.gtag("event", event, params);
    return;
  }
  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.push({ event, ...params });
  }
}

export function trackFileUploaded(
  format: string,
  source: "drop" | "sample" | "url" | "handoff",
) {
  // Param must NOT be named "source": gtag treats it as a campaign source and
  // overwrites session attribution (showed up in GA4 as source "drop" / (not set)).
  track("file_uploaded", { format, input_method: source });
}

export function trackSampleLoaded(format: string) {
  track("sample_loaded", { format });
}

export function trackFileConverted(from: Format, to: Format) {
  track("file_converted", {
    source_format: from,
    target_format: to,
    pair: `${from}-to-${to}`,
  });
}

// `from`/`to` are free strings so image/svg/dxf/gcode tools can label errors
// honestly (they used to all report "stl" → "stl", which made the
// source_format breakdown in GA4 useless).
export function trackConvertError(from: string, to: string, message: string) {
  track("convert_error", {
    source_format: from,
    target_format: to,
    pair: `${from}-to-${to}`,
    error: message.slice(0, 100),
  });
}

export function trackImageConverted(
  sourceExt: string,
  mode: "relief" | "lithophane",
) {
  track("file_converted", {
    source_format: sourceExt,
    target_format: "stl",
    pair: `${sourceExt}-to-stl`,
    image_mode: mode,
  });
}

export function trackMulticolorPreview(parts: number) {
  track("multicolor_preview", { parts });
}

export function trackMulticolorDownload(
  output: "3mf" | "zip",
  parts: number,
  access: "early_access" | "paid" = "early_access",
) {
  track("file_converted", {
    source_format: "image",
    target_format: output === "zip" ? "print-bundle" : "multicolor-3mf",
    pair: output === "zip" ? "image-to-print-bundle" : "image-to-multicolor-3mf",
    parts,
    access,
  });
}

export function trackProCheckoutClick(currency: string, parts: number) {
  track("pro_checkout_click", { product: "multicolor-print", currency, parts });
}

export function trackProPaymentReturn() {
  track("pro_payment_return", { product: "multicolor-print" });
}

export function trackProUnlocked(source: "payment_return" | "recovery" | "reload") {
  track("pro_unlocked", { product: "multicolor-print", source });
}

export function trackProRecovery(status: "paid" | "refunded") {
  track("pro_recovery", { product: "multicolor-print", status });
}

export function trackSvgConverted() {
  track("file_converted", {
    source_format: "svg",
    target_format: "stl",
    pair: "svg-to-stl",
  });
}

export function trackRendered(sourceExt: string, imageFormat: string) {
  track("file_converted", {
    source_format: sourceExt,
    target_format: imageFormat,
    pair: `${sourceExt}-to-${imageFormat}`,
  });
}

export function trackAffiliateClick(merchant: string, placement: string) {
  track("affiliate_click", { merchant, placement });
}

/** Viewer tool toggled on (section / measure), to see which tools get used. */
export function trackViewerTool(
  tool: "section" | "measure" | "angle" | "circle",
  format: string,
) {
  track("viewer_tool", { tool, file_format: format });
}

/** 2D vector conversions (SVG ↔ DXF) — free-string formats like trackConvertError. */
export function trackVectorConverted(from: string, to: string) {
  track("file_converted", {
    source_format: from,
    target_format: to,
    pair: `${from}-to-${to}`,
  });
}

/** Mesh compressor download: ratio is the share of triangles kept (0–1). */
export function trackCompressed(from: string, to: string, ratio: number) {
  track("file_converted", {
    source_format: from,
    target_format: to,
    pair: `${from}-compress-${to}`,
    keep_ratio: Math.round(ratio * 100) / 100,
  });
}

/**
 * A banner slot was wired up (not that a creative rendered — the ad iframe is
 * sandboxed and cross-origin, so its contents are unreadable by design).
 * Adsterra's own dashboard only shows ad impressions, and from some regions
 * their endpoints answer 403, so this event is the way to tell "no ads in my
 * country" apart from "the embed is broken for everyone": compare GA4
 * ad_slot_shown by country against Adsterra impressions.
 */
export function trackAdSlotShown(placement: string, size: string) {
  track("ad_slot_shown", { placement, size });
}
