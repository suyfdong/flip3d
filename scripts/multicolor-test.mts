// Multicolor image → print tests. Run: npx tsx scripts/multicolor-test.mts
import * as THREE from "three";
import JSZip from "jszip";
import { buildMulticolorModel, MULTICOLOR_DEFAULTS, type MulticolorOptions } from "@/lib/multicolor/build";
import { quantizeImage, removeSmallRegions, rgbToHex, type QuantizedImage } from "@/lib/multicolor/quantize";
import { buildMulticolorZip, writeMulticolorSvg } from "@/lib/multicolor/export";
import { exportTo3MF } from "@/lib/converters/3mf-writer";
import { analyzeGeometry } from "@/lib/repair/analyze";
import { capTriangularBoundaries } from "@/lib/multicolor/geometry";
import starHole from "./fixtures/multicolor-star-hole.json";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra = "") {
  if (cond) { pass++; console.log(`  ✓ ${name} ${extra}`); }
  else { fail++; console.log(`  ✗ FAIL: ${name} ${extra}`); }
}
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

console.log("colour quantization");
{
  const width = 16, height = 16;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    const color: [number, number, number] = x >= 2 && x < 6 && y >= 2 && y < 6
      ? [220, 30, 40]
      : x >= 10 && x < 14 && y >= 2 && y < 6
        ? [30, 70, 210]
        : x >= 2 && x < 6 && y >= 10 && y < 14
          ? [30, 160, 80]
          : [245, 245, 245];
    data.set([...color, 255], i);
  }
  const q = quantizeImage({ width, height, data }, 4);
  check("four exact input colours remain distinct", q.palette.length === 4 && new Set(q.palette.map(rgbToHex)).size === 4);
  const labels = [q.labels[2 * width + 2], q.labels[2 * width + 12], q.labels[12 * width + 2], q.labels[12 * width + 12]];
  check("four regions receive four labels", new Set(labels).size === 4);
  check("white border becomes the default base", rgbToHex(q.palette[q.baseIndex]) === "#f5f5f5");

  const alpha = new Uint8ClampedArray(8 * 8 * 4);
  for (let p = 0; p < 64; p++) {
    alpha[p * 4] = 200;
    alpha[p * 4 + 3] = p % 2 ? 255 : 0;
  }
  const aq = quantizeImage({ width: 8, height: 8, data: alpha }, 2);
  check("one-colour transparent logo gains a white base", aq.palette.length === 2 && aq.baseIndex === 1);
}

console.log("small-region cleanup");
{
  const mask = new Uint8Array(25);
  for (const p of [6, 7, 11, 12]) mask[p] = 1;
  mask[24] = 1;
  const cleaned = removeSmallRegions(mask, 5, 5, 2);
  check("isolated pixel removed, four-pixel region kept", cleaned.removedPixels === 1 && cleaned.mask[24] === 0 && cleaned.mask[6] === 1);
}

const width = 12, height = 12;
const labels = new Uint8Array(width * height);
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  if (y >= 3 && y < 9 && x >= 2 && x < 5) labels[y * width + x] = 1;
  if (y >= 3 && y < 9 && x >= 7 && x < 10) labels[y * width + x] = 2;
}
const quantized: QuantizedImage = {
  width,
  height,
  labels,
  palette: [[245, 245, 245], [220, 30, 40], [30, 70, 210]],
  baseIndex: 0,
  transparentPixels: 0,
};
const options: MulticolorOptions = {
  ...MULTICOLOR_DEFAULTS,
  widthMM: 60,
  baseIndex: 0,
  colors: ["#f5f5f5", "#dc1e28", "#1e46d2"],
  keyringHole: true,
};
const model = buildMulticolorModel(quantized, options);

console.log("printable colour geometry");
{
  check("base plus two artwork parts", model.parts.length === 3 && model.object.children.length === 3);
  check("slots are sequential with base first", model.parts.map((p) => p.slot).join(",") === "1,2,3" && model.parts[0].role === "base");
  check("keyring margin increases height to 72 mm", model.sizeMM[0] === 60 && model.sizeMM[1] === 72 && near(model.sizeMM[2], 2.8));
  model.object.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const issues = analyzeGeometry(mesh.geometry);
    check(`${mesh.name} is closed and manifold`, issues.isClosed && issues.isManifold, `(boundary ${issues.boundaryEdges}, non-manifold ${issues.nonManifoldEdges})`);
    check(`${mesh.name} has no degenerate triangles`, issues.degenerateTriangles === 0);
  });
  check("artwork sits above the 2 mm base", model.object.children.slice(1).every((m) => m.position.z === 2));
}

console.log("3MF, SVG and ZIP outputs");
{
  const preview = new THREE.Group();
  preview.rotation.x = -Math.PI / 2;
  preview.add(model.object);
  preview.updateMatrixWorld(true);
  const blob = await exportTo3MF(model.object);
  check("export detaches and restores the preview wrapper", model.object.parent === preview && preview.rotation.x === -Math.PI / 2);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("3D/3dmodel.model")!.async("string");
  check("three named objects and three build items", (xml.match(/<object\b/g) ?? []).length === 3 && (xml.match(/<item\b/g) ?? []).length === 3);
  check("three standard base materials", (xml.match(/<base\b/g) ?? []).length === 3);
  check("objects reference their filament property", xml.includes('pid="4" pindex="0"') && xml.includes('pid="4" pindex="2"'));
  check("base colour and keyring name survive", xml.includes('#F5F5F5FF') && xml.includes('name="Filament 1 Base"'));
  check("no vendor production dependency", !xml.includes("requiredextensions"));
  const baseXml = xml.match(/<object\b[^>]*name="Filament 1 Base"[^>]*>([\s\S]*?)<\/object>/)?.[1] ?? "";
  const vertices = [...baseXml.matchAll(/<vertex x="([\d.-]+)" y="([\d.-]+)" z="([\d.-]+)"/g)].map((m) => m.slice(1).map(Number));
  const min = [0, 1, 2].map((axis) => Math.min(...vertices.map((v) => v[axis])));
  const max = [0, 1, 2].map((axis) => Math.max(...vertices.map((v) => v[axis])));
  check("preview rotation never leaks into exported base", min[0] === -30 && max[0] === 30 && min[1] === -36 && max[1] === 36 && min[2] === 0 && max[2] === 2);

  const svg = writeMulticolorSvg(model);
  check("SVG has real 60 × 72 mm dimensions", svg.includes('width="60mm"') && svg.includes('height="72mm"'));
  check("SVG contains three coloured paths", (svg.match(/<path\b/g) ?? []).length === 3 && svg.includes('fill="#1e46d2"'));
  const coords = [...svg.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].flatMap((m) => [Number(m[1]), Number(m[2])]);
  check("all SVG geometry is inside the document", coords.every((v) => Number.isFinite(v) && v >= -0.001 && v <= 72.001));

  const bundle = await buildMulticolorZip(model, "badge");
  const files = Object.keys((await JSZip.loadAsync(await bundle.arrayBuffer())).files);
  check("ZIP contains 3MF, combined SVG and instructions", files.includes("badge-ams.3mf") && files.includes("badge-multicolor.svg") && files.includes("READ-ME.txt"));
  check("ZIP contains three aligned STL files", files.filter((f) => f.startsWith("stl/") && f.endsWith(".stl")).length === 3);
  check("ZIP contains three per-colour DXF files", files.filter((f) => f.startsWith("dxf/") && f.endsWith(".dxf")).length === 3);
}

console.log("diagonal pixels become manifold print parts");
{
  const diagonal: QuantizedImage = {
    width: 4,
    height: 4,
    labels: new Uint8Array(16),
    palette: [[245, 245, 245], [6, 182, 212]],
    baseIndex: 0,
    transparentPixels: 0,
  };
  for (let i = 0; i < 4; i++) diagonal.labels[i * 4 + i] = 1;
  const diagonalModel = buildMulticolorModel(diagonal, {
    ...MULTICOLOR_DEFAULTS,
    baseIndex: 0,
    colors: ["#f5f5f5", "#06b6d4"],
    cleanup: false,
  });
  const artwork = diagonalModel.parts.find((part) => part.role === "artwork")!;
  check("corner-only contacts split into four simple loops", artwork.polylines.length === 4);
  const mesh = diagonalModel.object.children[1] as THREE.Mesh;
  const issues = analyzeGeometry(mesh.geometry);
  check("diagonal artwork is closed and manifold", issues.isClosed && issues.isManifold, `(boundary ${issues.boundaryEdges}, non-manifold ${issues.nonManifoldEdges})`);
}

console.log("star-hole triangulation regression");
{
  const shape = new THREE.Shape(starHole[0].points.map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes.push(new THREE.Path(starHole[1].points.map(([x, y]) => new THREE.Vector2(x, y))));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  const before = analyzeGeometry(geometry);
  const repaired = capTriangularBoundaries(geometry);
  const after = analyzeGeometry(repaired);
  check("real star-hole fixture triggers the triangulator gap", before.boundaryEdges === 6);
  check("triangular cap repair closes the exact missing top and bottom faces", after.isManifold && after.triangles === before.triangles + 2);
  repaired.dispose();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
