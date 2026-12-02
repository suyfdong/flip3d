"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Dropzone from "@/components/Dropzone";
import { disposeObject, downloadBlob } from "@/lib/converters";
import { exportTo3MF } from "@/lib/converters/3mf-writer";
import {
  buildMulticolorModel,
  MULTICOLOR_DEFAULTS,
  type MulticolorModel,
} from "@/lib/multicolor/build";
import { quantizeImage, rgbToHex, type QuantizedImage } from "@/lib/multicolor/quantize";
import type { RgbaImage } from "@/lib/dxf/trace";
import {
  trackConvertError,
  trackFileUploaded,
  trackMulticolorDownload,
  trackMulticolorPreview,
  trackSampleLoaded,
} from "@/lib/analytics";

const MeshViewer = dynamic(() => import("@/components/MeshViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[440px] h-full items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-900">
      <span className="text-sm text-zinc-500">Loading 3D preview…</span>
    </div>
  ),
});

const IMAGE_ACCEPT = [".png", ".jpg", ".jpeg", ".webp"];
type Status = "idle" | "building" | "ready" | "error";

function sampleImage(source: ImageBitmap | HTMLCanvasElement, resolution: number): RgbaImage {
  const scale = Math.min(1, resolution / Math.max(source.width, source.height));
  const width = Math.max(2, Math.round(source.width * scale));
  const height = Math.max(2, Math.round(source.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser could not read the image.");
  context.drawImage(source, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

function makeSample(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 440;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f5f7fa";
  ctx.fillRect(0, 0, 600, 440);

  ctx.fillStyle = "#172554";
  ctx.beginPath();
  ctx.arc(300, 220, 150, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#06b6d4";
  ctx.beginPath();
  ctx.arc(300, 220, 112, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f59e0b";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    const radius = i % 2 ? 43 : 92;
    const x = 300 + Math.cos(angle) * radius;
    const y = 220 + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  return canvas;
}

export default function Multicolor3mfTool() {
  const imageRef = useRef<ImageBitmap | HTMLCanvasElement | null>(null);
  const [imageVersion, setImageVersion] = useState(0);
  const [fileName, setFileName] = useState("");
  const [colorCount, setColorCount] = useState(4);
  const [resolution, setResolution] = useState(192);
  const [quantized, setQuantized] = useState<QuantizedImage | null>(null);
  const [baseIndex, setBaseIndex] = useState(0);
  const [colors, setColors] = useState<string[]>([]);
  const [widthMM, setWidthMM] = useState(MULTICOLOR_DEFAULTS.widthMM);
  const [baseMM, setBaseMM] = useState(MULTICOLOR_DEFAULTS.baseMM);
  const [raisedMM, setRaisedMM] = useState(MULTICOLOR_DEFAULTS.raisedMM);
  const [nozzleMM, setNozzleMM] = useState(MULTICOLOR_DEFAULTS.nozzleMM);
  const [keyringHole, setKeyringHole] = useState(false);
  const [cleanup, setCleanup] = useState(true);
  const [model, setModel] = useState<MulticolorModel | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<"3mf" | "zip" | null>(null);

  useEffect(() => {
    if (!model) return;
    return () => disposeObject(model.object);
  }, [model]);

  useEffect(() => () => {
    if (imageRef.current instanceof ImageBitmap) imageRef.current.close();
  }, []);

  useEffect(() => {
    const source = imageRef.current;
    if (!source) return;
    const handle = setTimeout(() => {
      try {
        const next = quantizeImage(sampleImage(source, resolution), colorCount);
        setQuantized(next);
        setBaseIndex(next.baseIndex);
        setColors(next.palette.map(rgbToHex));
        setErrorMsg(null);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not separate the image colours";
        setErrorMsg(message);
        setStatus("error");
        setQuantized(null);
        trackConvertError("image", "multicolor-3mf", message);
      }
    }, 120);
    return () => clearTimeout(handle);
  }, [imageVersion, resolution, colorCount]);

  useEffect(() => {
    if (!quantized || colors.length !== quantized.palette.length) return;
    const handle = setTimeout(() => {
      setStatus("building");
      try {
        const next = buildMulticolorModel(quantized, {
          widthMM,
          baseMM,
          raisedMM,
          nozzleMM,
          baseIndex,
          colors,
          keyringHole,
          cleanup,
        });
        setModel(next);
        setStatus("ready");
        setErrorMsg(null);
        trackMulticolorPreview(next.parts.length);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not build the printable model";
        setModel(null);
        setStatus("error");
        setErrorMsg(message);
        trackConvertError("image", "multicolor-3mf", message);
      }
    }, 140);
    return () => clearTimeout(handle);
  }, [quantized, baseIndex, colors, widthMM, baseMM, raisedMM, nozzleMM, keyringHole, cleanup]);

  const loadImage = useCallback(async (
    source: Blob | HTMLCanvasElement,
    name: string,
    origin: "drop" | "sample",
  ) => {
    try {
      const next = source instanceof Blob ? await createImageBitmap(source) : source;
      if (imageRef.current instanceof ImageBitmap) imageRef.current.close();
      imageRef.current = next;
      setFileName(name);
      setModel(null);
      setQuantized(null);
      setStatus("building");
      setErrorMsg(null);
      setImageVersion((v) => v + 1);
      if (origin === "sample") trackSampleLoaded("multicolor-3mf");
      else trackFileUploaded("image", origin);
    } catch {
      setErrorMsg("That image could not be decoded. Try a PNG, JPG or WebP.");
      setStatus("error");
    }
  }, []);

  const handleFile = useCallback((buffer: ArrayBuffer, name: string) => {
    const extension = name.split(".").pop()?.toLowerCase();
    const type = extension === "jpg" || extension === "jpeg"
      ? "image/jpeg"
      : extension === "webp"
        ? "image/webp"
        : "image/png";
    void loadImage(new Blob([buffer], { type }), name, "drop");
  }, [loadImage]);

  const reset = () => {
    if (imageRef.current instanceof ImageBitmap) imageRef.current.close();
    imageRef.current = null;
    setFileName("");
    setModel(null);
    setQuantized(null);
    setStatus("idle");
    setErrorMsg(null);
  };

  const download = async (format: "3mf" | "zip") => {
    if (!model) return;
    setDownloading(format);
    setErrorMsg(null);
    try {
      const base = fileName.replace(/\.[^.]+$/, "") || "multicolor-print";
      if (format === "3mf") {
        downloadBlob(await exportTo3MF(model.object), `${base}-ams.3mf`);
      } else {
        const { buildMulticolorZip } = await import("@/lib/multicolor/export");
        downloadBlob(await buildMulticolorZip(model, base), `${base}-print-bundle.zip`);
      }
      trackMulticolorDownload(format, model.parts.length);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "The download could not be created.");
    } finally {
      setDownloading(null);
    }
  };

  const updateColor = (index: number, value: string) => {
    setColors((current) => current.map((color, i) => i === index ? value : color));
  };

  const loaded = Boolean(fileName);

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-12">
      {!loaded ? (
        <>
          <div className="mx-auto max-w-3xl text-center mb-9">
            <div className="inline-flex items-center rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-cyan-700 dark:border-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-300 mb-5">
              Early access · free preview and export
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight mb-5">
              Image to <span className="bg-gradient-to-r from-blue-500 to-cyan-500 bg-clip-text text-transparent">Multicolor 3MF</span>
            </h1>
            <p className="text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Turn a logo, badge or drawing into separate, aligned parts for Bambu AMS, OrcaSlicer and Prusa MMU. Choose the filaments, add a base or keyring hole, and inspect the real geometry before downloading.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-zinc-500 dark:text-zinc-400">
              <span>2–4 printable colours</span>
              <span>No image upload</span>
              <span>No signup</span>
            </div>
          </div>
          <div className="max-w-2xl mx-auto">
            <Dropzone onFileLoaded={handleFile} accept={IMAGE_ACCEPT} label="logo or image" />
            <div className="mt-4 flex items-center justify-center gap-2 text-sm">
              <span className="text-zinc-500">No image handy?</span>
              <button
                onClick={() => void loadImage(makeSample(), "flip3d-ams-badge.png", "sample")}
                className="rounded-full border border-zinc-300 px-3 py-1 font-mono text-xs uppercase transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-zinc-700 dark:hover:bg-blue-950/30"
              >
                Try the AMS badge
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-cyan-600 dark:text-cyan-400">Multicolor print studio</div>
              <h1 className="text-2xl font-semibold tracking-tight">{fileName}</h1>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                {model ? `${model.parts.length} filament parts · ${Math.round(model.triangles).toLocaleString()} triangles · ${model.sizeMM.map((v, i) => v.toFixed(i === 2 ? 1 : 0)).join(" × ")} mm` : "Building the printable geometry…"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => void download("3mf")}
                disabled={!model || downloading !== null}
                className="rounded-lg bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {downloading === "3mf" ? "Writing 3MF…" : "Download AMS 3MF"}
              </button>
              <button
                onClick={() => void download("zip")}
                disabled={!model || downloading !== null}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:border-blue-400 hover:bg-blue-50 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-blue-950/30"
              >
                {downloading === "zip" ? "Packing ZIP…" : "Full print bundle"}
              </button>
              <button
                onClick={reset}
                className="rounded-lg px-3 py-2 text-sm text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
              >
                New image
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="order-2 lg:order-1">
              <div className="h-[480px] lg:h-[590px]">
                <MeshViewer object={model?.object ?? null} preserveView />
              </div>
              <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs leading-relaxed text-blue-900 dark:border-blue-900 dark:bg-blue-950/20 dark:text-blue-200">
                Each colour is a separate numbered part. In Bambu Studio or OrcaSlicer, sync your AMS and check every part&apos;s filament before slicing. Flip3D cannot know which physical spools are loaded.
              </div>
            </div>

            <aside className="order-1 space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm lg:order-2 dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Print colours</h2>
                  <span className="text-xs text-zinc-500">Base + artwork</span>
                </div>
                <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
                  {[2, 3, 4].map((count) => (
                    <button
                      key={count}
                      onClick={() => setColorCount(count)}
                      className={`rounded-md px-3 py-1.5 text-sm transition-colors ${colorCount === count ? "bg-white font-medium shadow-sm dark:bg-zinc-700" : "text-zinc-500"}`}
                    >
                      {count} colours
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  {model?.parts.map((part) => (
                    <div key={`${part.sourceIndex}-${part.slot}`} className="rounded-lg border border-zinc-200 p-2.5 dark:border-zinc-800">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="color"
                          aria-label={`Colour for filament ${part.slot}`}
                          value={colors[part.sourceIndex] ?? part.color}
                          onChange={(event) => updateColor(part.sourceIndex, event.target.value)}
                          className="h-8 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium">Filament {part.slot}</div>
                          <div className="text-[11px] uppercase tracking-wide text-zinc-500">{part.role === "base" ? "Base plate" : "Raised artwork"}</div>
                        </div>
                        {part.role !== "base" && (
                          <button
                            onClick={() => setBaseIndex(part.sourceIndex)}
                            className="text-xs text-blue-600 hover:underline dark:text-blue-400"
                          >
                            Use as base
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4 border-t border-zinc-200 pt-5 dark:border-zinc-800">
                <Slider label="Print width" value={widthMM} min={40} max={200} step={5} unit="mm" onChange={setWidthMM} />
                <Slider label="Base thickness" value={baseMM} min={0.8} max={4} step={0.2} unit="mm" onChange={setBaseMM} />
                <Slider label="Raised artwork" value={raisedMM} min={0.4} max={2} step={0.1} unit="mm" onChange={setRaisedMM} />
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Nozzle
                  <select value={nozzleMM} onChange={(event) => setNozzleMM(Number(event.target.value))} className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-2 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                    {[0.2, 0.4, 0.6, 0.8].map((size) => <option key={size} value={size}>{size} mm</option>)}
                  </select>
                </label>
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Detail
                  <select value={resolution} onChange={(event) => setResolution(Number(event.target.value))} className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-2 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                    <option value={128}>Draft · 128 px</option>
                    <option value={192}>Normal · 192 px</option>
                    <option value={256}>Fine · 256 px</option>
                  </select>
                </label>
              </div>

              <div className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
                <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <input type="checkbox" checked={keyringHole} onChange={(event) => setKeyringHole(event.target.checked)} className="mt-0.5 accent-blue-500" />
                  <span>
                    <span className="block font-medium">Keyring hole</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500">Adds a 5 mm through-hole in a 12 mm margin above the artwork.</span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <input type="checkbox" checked={cleanup} onChange={(event) => setCleanup(event.target.checked)} className="mt-0.5 accent-blue-500" />
                  <span>
                    <span className="block font-medium">Clean tiny colour islands</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500">Removes isolated specks using the selected nozzle size.</span>
                  </span>
                </label>
              </div>

              {model && model.removedPixels > 0 && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                  {model.removedPixels.toLocaleString()} sampled pixels were removed as isolated specks. Check thin lettering in the preview and final slice.
                </p>
              )}
            </aside>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 px-4 py-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <span>Early access: 3MF, aligned STL files, SVG and DXF are free while print quality is being tested.</span>
            <span>Image processing never leaves this device.</span>
          </div>
        </>
      )}

      {errorMsg && (
        <div role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
          {errorMsg}
        </div>
      )}
      {status === "building" && !model && loaded && (
        <p className="mt-4 text-center text-sm text-zinc-500">Separating colours and building closed print parts…</p>
      )}
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-sm">
        <span className="text-zinc-700 dark:text-zinc-300">{label}</span>
        <span className="font-mono tabular-nums text-zinc-500">{value}{unit}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="w-full accent-blue-500" />
    </label>
  );
}
