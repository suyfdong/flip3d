import JSZip from "jszip";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { exportTo3MF } from "@/lib/converters/3mf-writer";
import { inOwnFrame } from "@/lib/converters/stats";
import { writeDxfPolylines } from "@/lib/dxf/write";
import type { Polyline } from "@/lib/dxf/write";
import type { MulticolorModel, MulticolorPart } from "./build";

function number(value: number): string {
  return value.toFixed(4).replace(/\.?0+$/, "");
}

function pathData(polylines: Polyline[], width: number, maxY: number): string {
  return polylines.map((line) => line.points.map(([x, y], i) =>
    `${i === 0 ? "M" : "L"}${number(x + width / 2)} ${number(maxY - y)}`,
  ).join(" ") + " Z").join(" ");
}

export function writeMulticolorSvg(model: MulticolorModel): string {
  const [width, height] = model.sizeMM;
  const maxY = height / 2;
  const paths = model.parts.map((part) =>
    `  <path id="filament-${part.slot}" fill="${part.color}" fill-rule="evenodd" d="${pathData(part.polylines, width, maxY)}"/>`
  );
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${number(width)}mm" height="${number(height)}mm" viewBox="0 0 ${number(width)} ${number(height)}">`,
    "  <title>Flip3D multicolor print</title>",
    ...paths,
    `</svg>`,
    "",
  ].join("\n");
}

function partMesh(model: MulticolorModel, part: MulticolorPart) {
  return model.object.children.find((child) => child.userData.filamentSlot === part.slot);
}

export function buildMulticolorZip(
  model: MulticolorModel,
  baseName: string,
): Promise<Blob> {
  return inOwnFrame(model.object, () => buildMulticolorZipOwnFrame(model, baseName));
}

async function buildMulticolorZipOwnFrame(
  model: MulticolorModel,
  baseName: string,
): Promise<Blob> {
  const zip = new JSZip();
  const tmf = await exportTo3MF(model.object);
  zip.file(`${baseName}-ams.3mf`, new Uint8Array(await tmf.arrayBuffer()));
  zip.file(`${baseName}-multicolor.svg`, writeMulticolorSvg(model));

  for (const part of model.parts) {
    const mesh = partMesh(model, part);
    if (!mesh) continue;
    const role = part.role === "base" ? "base" : "colour";
    const result = new STLExporter().parse(mesh, { binary: true });
    const buffer = result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength);
    zip.file(`stl/filament-${String(part.slot).padStart(2, "0")}-${role}.stl`, buffer);
    zip.file(
      `dxf/filament-${String(part.slot).padStart(2, "0")}-${role}.dxf`,
      writeDxfPolylines(part.polylines, { units: "mm", layer: `FILAMENT_${part.slot}` }),
    );
  }

  zip.file("READ-ME.txt", [
    "Flip3D multicolor print",
    "",
    "Open the AMS 3MF in Bambu Studio or OrcaSlicer.",
    "Every colour is a separate numbered part. Sync your AMS, then check the",
    "filament assigned to every part before slicing. The file does not know",
    "which physical spools are loaded in your printer.",
    "",
    "The STL folder has one aligned STL per colour for other slicers.",
    "The SVG keeps every colour together. DXF files are separated by filament.",
    "Check thin details and the sliced preview before printing.",
  ].join("\n"));

  return zip.generateAsync({
    type: "blob",
    mimeType: "application/zip",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
