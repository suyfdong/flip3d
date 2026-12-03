import type { Metadata } from "next";
import { FORMAT_LABELS, type Format } from "./converters";

export const SITE_URL = "https://flip3d.app";

export function buildConverterMetadata(from: Format, to: Format): Metadata {
  const fromLabel = FORMAT_LABELS[from];
  const toLabel = FORMAT_LABELS[to];
  const path = `/${from}-to-${to}/`;
  const title = `${fromLabel} to ${toLabel} Converter — Free Online | No Signup Required`;
  // Carries both phrasings: the noun form ("X to Y") that titles the page and
  // the verb/converter forms ("convert X to Y", "free X to Y converter",
  // "... online") which are a separate, much less contested query cluster.
  const description = `Convert ${fromLabel} to ${toLabel} online in your browser — a free ${fromLabel} to ${toLabel} converter with no signup. Instant and 100% local: no upload, no watermark, no file-size limit.`;
  const url = `${SITE_URL}${path}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: "Flip3D",
      locale: "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${fromLabel} → ${toLabel} — Free Online Converter`,
      description: `Convert ${fromLabel} to ${toLabel} in your browser. No signup. 100% local.`,
    },
  };
}

export const CONVERTER_ROUTES: Array<{ from: Format; to: Format }> = [
  // Mesh ↔ mesh full matrix (5 mesh × 4 = 20)
  { from: "stl", to: "obj" }, { from: "obj", to: "stl" },
  { from: "stl", to: "glb" }, { from: "glb", to: "stl" },
  { from: "stl", to: "3mf" }, { from: "3mf", to: "stl" },
  { from: "stl", to: "ply" }, { from: "ply", to: "stl" },
  { from: "obj", to: "glb" }, { from: "glb", to: "obj" },
  { from: "obj", to: "3mf" }, { from: "3mf", to: "obj" },
  { from: "obj", to: "ply" }, { from: "ply", to: "obj" },
  { from: "glb", to: "3mf" }, { from: "3mf", to: "glb" },
  { from: "glb", to: "ply" }, { from: "ply", to: "glb" },
  { from: "3mf", to: "ply" }, { from: "ply", to: "3mf" },
  // Source-only → mesh
  { from: "step", to: "stl" }, { from: "step", to: "obj" },
  { from: "step", to: "glb" }, { from: "step", to: "3mf" },
  { from: "step", to: "ply" },
  { from: "iges", to: "stl" }, { from: "iges", to: "obj" },
  { from: "iges", to: "glb" }, { from: "iges", to: "3mf" },
  { from: "iges", to: "ply" },
  { from: "fbx", to: "stl" }, { from: "fbx", to: "obj" },
  { from: "fbx", to: "glb" }, { from: "fbx", to: "3mf" },
  { from: "fbx", to: "ply" },
  { from: "dae", to: "stl" }, { from: "dae", to: "obj" },
  { from: "dae", to: "glb" }, { from: "dae", to: "3mf" },
  { from: "dae", to: "ply" },
  { from: "usdz", to: "stl" }, { from: "usdz", to: "obj" },
  { from: "usdz", to: "glb" }, { from: "usdz", to: "3mf" },
  { from: "usdz", to: "ply" },
  { from: "wrl", to: "stl" }, { from: "wrl", to: "obj" },
  { from: "wrl", to: "glb" }, { from: "wrl", to: "3mf" },
  { from: "wrl", to: "ply" },
];

export const REFERENCE_ROUTES: Array<{ slug: string; title: string }> = [
  {
    slug: "stl-vs-obj-vs-3mf",
    title: "STL vs OBJ vs 3MF vs GLB vs PLY",
  },
  {
    slug: "bambu-vs-prusa",
    title: "Bambu Lab vs Prusa — Slicers, 3MF, Workflow",
  },
  {
    slug: "metal-gauge-chart",
    title: "Sheet Metal Gauge to mm/inch Chart",
  },
];

// Directory / index pages. /converters is the browsable hub over every
// converter, viewer and tool — the site had no index except the footer.
export const HUB_ROUTES: Array<{ slug: string; title: string }> = [
  { slug: "converters", title: "All 3D File Converters" },
];

export const LEGAL_ROUTES: Array<{ slug: string }> = [
  { slug: "about" },
  { slug: "pricing" },
  { slug: "privacy" },
  { slug: "terms" },
];

export const TOOL_ROUTES: Array<{ slug: string; title: string }> = [
  {
    slug: "bambu-3mf-to-prusa",
    title: "Bambu 3MF to Prusa 3MF Converter",
  },
  {
    slug: "prusa-3mf-to-bambu",
    title: "Prusa 3MF to Bambu 3MF Converter",
  },
  {
    slug: "gcode-simulator",
    title: "G-code Viewer & Simulator",
  },
  {
    slug: "stl-repair",
    title: "STL Repair",
  },
  {
    slug: "print-checker",
    title: "3D Print Checker",
  },
  {
    slug: "stl-editor",
    title: "Free STL Editor",
  },
  {
    slug: "3d-model-compressor",
    title: "3D Model Compressor",
  },
];

// Image → 3D (heightmap / lithophane) landing pages. Root-level short URLs
// matching the search queries (image to stl / png to stl / jpg to stl).
export const IMAGE_ROUTES: Array<{ slug: string; title: string }> = [
  { slug: "image-to-stl", title: "Image to STL" },
  { slug: "png-to-stl", title: "PNG to STL" },
  { slug: "jpg-to-stl", title: "JPG to STL" },
  // ".jpeg" and ".jpg" are both real, in-use spellings of the same extension —
  // a true alias, not a misspelling, so it gets its own URL + canonical (same
  // precedent as /stp-to-stl). Evidence: 3dpea ranks #5 for "jpeg to stl" with
  // its /JPEG-to-STL page but only #39 with /JPG-to-STL — 34 places apart on
  // the same content. Copy is deliberately distinct (compression artifacts).
  { slug: "jpeg-to-stl", title: "JPEG to STL" },
  { slug: "lithophane-generator", title: "Lithophane Generator" },
  // Same heightmap pipeline, OBJ output (convert3d png/jpg/image→obj cluster).
  { slug: "image-to-obj", title: "Image to OBJ" },
  { slug: "png-to-obj", title: "PNG to OBJ" },
  { slug: "jpg-to-obj", title: "JPG to OBJ" },
  // Same heightmap, 3MF output. 3MF is units-aware where STL is not, and the
  // query has its own (tiny but very low-KD) cluster.
  { slug: "png-to-3mf", title: "PNG to 3MF" },
  { slug: "image-to-3mf", title: "Image to 3MF" },
  { slug: "image-to-multicolor-3mf", title: "Image to Multicolor 3MF" },
  // "image to color stl" is its own intent: people want colour out, and STL
  // has no colour channel. The page says so and exports PLY/GLB instead.
  { slug: "image-to-color-stl", title: "Image to Color STL" },
  // "photo/picture to stl" + "3d print a photo/picture" query clusters
  // (hyper3d.ai keyword analysis). Same heightmap pipeline, distinct queries.
  { slug: "photo-to-stl", title: "Photo to STL" },
  { slug: "picture-to-stl", title: "Picture to STL" },
];

// Vector → 3D (SVG extrude) landing pages. Separate pipeline from the mesh
// converters (SVGLoader + ExtrudeGeometry), so they get their own group.
export const VECTOR_ROUTES: Array<{ slug: string; title: string }> = [
  { slug: "svg-to-stl", title: "SVG to STL" },
];

// DXF (2D CAD / laser + CNC) pages. Three separate pipelines, none of which
// touch the mesh converter: raster tracing (image → DXF), mesh sectioning
// (STL/STEP → DXF) and DXF parsing + extrusion (DXF → mesh).
export const DXF_ROUTES: Array<{ slug: string; title: string }> = [
  { slug: "jpg-to-dxf", title: "JPG to DXF" },
  { slug: "png-to-dxf", title: "PNG to DXF" },
  { slug: "image-to-dxf", title: "Image to DXF" },
  { slug: "stl-to-dxf", title: "STL to DXF" },
  { slug: "stl-to-svg", title: "STL to SVG" },
  { slug: "step-to-dxf", title: "STEP to DXF" },
  { slug: "dxf-to-stl", title: "DXF to STL" },
  { slug: "dxf-viewer", title: "Online DXF Viewer" },
  { slug: "svg-to-dxf", title: "SVG to DXF" },
  { slug: "dxf-to-svg", title: "DXF to SVG" },
];

// 3D → raster image renderers. Not mesh conversion: the model is rendered
// offscreen with WebGL and the output is a picture (lib/render/*). Captures the
// "<format> to png/jpg" cluster — convert3d ranks #2 for "obj to png" with its
// /render-model page, so the intent is proven; we had nothing on it.
export const RENDER_ROUTES: Array<{ slug: string; title: string }> = [
  { slug: "stl-to-jpg", title: "STL to JPG" },
  { slug: "obj-to-png", title: "OBJ to PNG" },
  { slug: "glb-to-png", title: "GLB to PNG" },
];

// Extension-alias converter pages: same engine as a CONVERTER_ROUTE but a
// distinct search query gets its own URL + canonical (e.g. .stp vs .step).
export const ALIAS_ROUTES: Array<{ slug: string; title: string }> = [
  { slug: "stp-to-stl", title: "STP to STL" },
  // glTF parses identically to GLB (GLTFLoader), but "gltf to obj" is its own
  // query cluster, so it gets its own URL + canonical.
  { slug: "gltf-to-obj", title: "glTF to OBJ" },
];

// In-browser 3D viewer landing pages. Reuse the existing MeshViewer engine —
// no export, just open + inspect. Captures the "<format> viewer" query cluster
// (online stl viewer / obj viewer / fbx viewer / ply viewer / glb viewer) and
// feeds the iframe-embed backlink surface.
export const VIEWER_ROUTES: Array<{ slug: string; title: string }> = [
  { slug: "stl-viewer", title: "Online STL Viewer" },
  { slug: "obj-viewer", title: "Online OBJ Viewer" },
  { slug: "fbx-viewer", title: "Online FBX Viewer" },
  { slug: "ply-viewer", title: "Online PLY Viewer" },
  { slug: "glb-viewer", title: "Online GLB & glTF Viewer" },
  { slug: "3mf-viewer", title: "Online 3MF Viewer" },
  // CAD viewers (occt-import-js tessellation). "stp file viewer" and
  // "step viewer online" are separate query clusters, so .stp gets its own
  // URL + canonical, same as /stp-to-stl.
  { slug: "step-viewer", title: "Online STEP Viewer" },
  { slug: "stp-viewer", title: "Free STP File Viewer" },
  { slug: "iges-viewer", title: "Online IGES Viewer" },
  { slug: "dae-viewer", title: "Online DAE (Collada) Viewer" },
  { slug: "usdz-viewer", title: "USDZ Viewer" },
  { slug: "wrl-viewer", title: "WRL (VRML) Viewer" },
];
