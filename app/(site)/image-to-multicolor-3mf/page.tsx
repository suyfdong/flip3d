import type { Metadata } from "next";
import Multicolor3mfTool from "@/components/Multicolor3mfTool";
import SeoFaqSection from "@/components/SeoFaqSection";
import { SITE_URL } from "@/lib/seo";

const URL = `${SITE_URL}/image-to-multicolor-3mf/`;
const title = "Image to Multicolor 3MF — Free Preview for Bambu AMS";
const description = "Turn a PNG or JPG logo into an aligned multicolor 3MF. Separate 2–4 printable colours, add a base or keyring hole, preview the real parts and export locally for Bambu Studio, OrcaSlicer or Prusa MMU.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: URL },
  openGraph: {
    title,
    description,
    url: URL,
    siteName: "Flip3D",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

const ABOUT = [
  "A multicolor print needs more than a coloured preview. Flip3D separates the image into a small number of printable regions, traces each region, and builds a closed raised part for every colour. The parts stay aligned on a shared base, so there is no manual SVG splitting or re-aligning in the slicer.",
  "Choose two, three or four colours, pick which one becomes the base, and adjust the colours to match the filament you actually own. The nozzle setting controls how aggressively isolated specks are removed. The keyring option adds a real 5 mm through-hole in a separate margin above the artwork rather than cutting through the design.",
  "The image and generated model stay on your device. The 3MF stores standard base materials and numbered parts; after opening it, sync your AMS or MMU and check the filament assigned to each part. The full bundle also contains aligned per-colour STL files, a combined SVG and per-colour DXF outlines. Optional checkout is handled by Waffo; your image is never sent to Waffo or Flip3D.",
];

const FAQ = [
  {
    q: "Which images work best?",
    a: "Flat-colour logos, icons, badges, stickers and clean drawings work best. Photographs and soft gradients are reduced to a few flat colour regions, so fine shading will not survive. This is a print-preparation tool, not an AI photo-to-3D generator.",
  },
  {
    q: "Will Bambu Studio automatically know my AMS colours?",
    a: "No tool can know which spools are physically loaded. Flip3D writes numbered, separately coloured parts. Open the 3MF, sync your AMS, then match each numbered part to the filament you want before slicing.",
  },
  {
    q: "What is inside the full print bundle?",
    a: "The AMS-ready 3MF, one aligned STL per colour, a combined multicolor SVG, one DXF outline file per colour and a short read-me with slicer instructions.",
  },
  {
    q: "Does the keyring hole damage the artwork?",
    a: "No extra margin is cut from the image. Enabling it adds 12 mm above the artwork and places a 5 mm diameter through-hole in that margin. The preview shows the exact result.",
  },
  {
    q: "Are very small colour details printable?",
    a: "Not always. The cleanup option removes isolated regions that are too small for the selected nozzle, but you should still inspect the preview and the sliced layers. For fine lettering, choose a larger print width or a 0.2 mm nozzle.",
  },
  {
    q: "Is the tool free and is my image uploaded?",
    a: "Colour separation and the real 3D preview are free, with no signup or watermark. The page shows whether exports are in free early access or require a one-time project purchase before checkout. Images and geometry are processed in your browser; a purchase stores only the order details needed to restore access.",
  },
];

export default function Page() {
  return (
    <>
      <Multicolor3mfTool />
      <SeoFaqSection
        crumbName="Image to Multicolor 3MF"
        crumbUrl={URL}
        aboutTitle="From a flat image to separate filament parts"
        about={ABOUT}
        stepsTitle="How to make a multicolor 3MF"
        steps={[
          { title: "Upload and separate the colours", body: "Drop a PNG, JPG or WebP. Choose two to four colours and select the colour that should form the base plate." },
          { title: "Make it printable", body: "Set the real width, base and raised thickness, nozzle size and optional keyring hole. Rotate the actual 3D result to inspect every part." },
          { title: "Download and check the AMS mapping", body: "Open the 3MF in Bambu Studio or OrcaSlicer, sync your AMS and assign the numbered parts to your loaded filaments. Use the STL bundle for other slicers." },
        ]}
        faq={FAQ}
        related={[
          { href: "/image-to-3mf/", title: "Image to 3MF", desc: "Single-colour relief, lithophane or flat logo" },
          { href: "/png-to-3mf/", title: "PNG to 3MF", desc: "Transparent PNG to a single-colour printable model" },
          { href: "/3mf-viewer/", title: "3MF Viewer", desc: "Inspect the exported parts and colours before slicing" },
          { href: "/tools/3d-model-compressor/", title: "3D Model Compressor", desc: "Reduce a heavy mesh while preserving its shape" },
        ]}
      />
    </>
  );
}
