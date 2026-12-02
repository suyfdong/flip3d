import type { RgbaImage } from "@/lib/dxf/trace";

export type Rgb = [number, number, number];

export type QuantizedImage = {
  width: number;
  height: number;
  labels: Uint8Array;
  palette: Rgb[];
  baseIndex: number;
  transparentPixels: number;
};

export function rgbToHex(rgb: Rgb): string {
  return `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
}

export function hexToRgb(hex: string): Rgb {
  const value = hex.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(value)) throw new Error("Expected a six-digit colour.");
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function distance2(a: Rgb, b: Rgb): number {
  const r = a[0] - b[0];
  const g = a[1] - b[1];
  const b_ = a[2] - b[2];
  return r * r * 0.3 + g * g * 0.59 + b_ * b_ * 0.11;
}

type Bucket = { pixels: Rgb[] };

function splitBucket(bucket: Bucket): [Bucket, Bucket] | null {
  if (bucket.pixels.length < 2) return null;
  const min: Rgb = [255, 255, 255];
  const max: Rgb = [0, 0, 0];
  for (const p of bucket.pixels) {
    for (let c = 0; c < 3; c++) {
      min[c] = Math.min(min[c], p[c]);
      max[c] = Math.max(max[c], p[c]);
    }
  }
  let channel = 0;
  let range = 0;
  for (let c = 0; c < 3; c++) {
    if (max[c] - min[c] > range) {
      channel = c;
      range = max[c] - min[c];
    }
  }
  if (range < 2) return null;
  const sorted = bucket.pixels.slice().sort((a, b) => a[channel] - b[channel]);
  const mid = Math.floor(sorted.length / 2);
  return [{ pixels: sorted.slice(0, mid) }, { pixels: sorted.slice(mid) }];
}

function bucketScore(bucket: Bucket): number {
  if (bucket.pixels.length < 2) return 0;
  const min: Rgb = [255, 255, 255];
  const max: Rgb = [0, 0, 0];
  for (const p of bucket.pixels) {
    for (let c = 0; c < 3; c++) {
      min[c] = Math.min(min[c], p[c]);
      max[c] = Math.max(max[c], p[c]);
    }
  }
  return Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) * Math.sqrt(bucket.pixels.length);
}

function average(pixels: Rgb[]): Rgb {
  const total = [0, 0, 0];
  for (const p of pixels) {
    total[0] += p[0];
    total[1] += p[1];
    total[2] += p[2];
  }
  return total.map((v) => Math.round(v / pixels.length)) as Rgb;
}

function farthestPixel(pixels: Rgb[], centers: Rgb[]): Rgb {
  let best = pixels[0];
  let bestDistance = -1;
  for (const p of pixels) {
    let nearest = Infinity;
    for (const center of centers) nearest = Math.min(nearest, distance2(p, center));
    if (nearest > bestDistance) {
      best = p;
      bestDistance = nearest;
    }
  }
  return best;
}

function refinePalette(pixels: Rgb[], initial: Rgb[], count: number): Rgb[] {
  const centers = initial.slice();
  while (centers.length < count) centers.push(farthestPixel(pixels, centers));
  for (let iteration = 0; iteration < 8; iteration++) {
    const sums = centers.map(() => [0, 0, 0]);
    const counts = new Uint32Array(centers.length);
    for (const p of pixels) {
      let best = 0;
      let bestDistance = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = distance2(p, centers[c]);
        if (d < bestDistance) {
          best = c;
          bestDistance = d;
        }
      }
      counts[best]++;
      sums[best][0] += p[0];
      sums[best][1] += p[1];
      sums[best][2] += p[2];
    }
    for (let c = 0; c < centers.length; c++) {
      centers[c] = counts[c]
        ? sums[c].map((v) => Math.round(v / counts[c])) as Rgb
        : farthestPixel(pixels, centers);
    }
  }
  return centers;
}

function medianCut(pixels: Rgb[], count: number): Rgb[] {
  const buckets: Bucket[] = [{ pixels }];
  while (buckets.length < count) {
    let index = -1;
    let score = 0;
    for (let i = 0; i < buckets.length; i++) {
      const candidate = bucketScore(buckets[i]);
      if (candidate > score) {
        index = i;
        score = candidate;
      }
    }
    if (index < 0) break;
    const split = splitBucket(buckets[index]);
    if (!split) break;
    buckets.splice(index, 1, ...split);
  }
  return refinePalette(pixels, buckets.map((b) => average(b.pixels)), count);
}

function defaultBaseIndex(
  labels: Uint8Array,
  width: number,
  height: number,
  paletteSize: number,
): number {
  const counts = new Uint32Array(paletteSize);
  for (let x = 0; x < width; x++) {
    for (const y of [0, height - 1]) {
      const label = labels[y * width + x];
      if (label !== 255) counts[label]++;
    }
  }
  for (let y = 1; y < height - 1; y++) {
    for (const x of [0, width - 1]) {
      const label = labels[y * width + x];
      if (label !== 255) counts[label]++;
    }
  }
  let best = 0;
  for (let i = 1; i < counts.length; i++) if (counts[i] > counts[best]) best = i;
  return best;
}

export function quantizeImage(img: RgbaImage, requestedColors: number): QuantizedImage {
  const { width, height, data } = img;
  if (width < 2 || height < 2 || data.length < width * height * 4) {
    throw new Error("The image is too small to separate into colours.");
  }
  const count = Math.max(2, Math.min(4, Math.round(requestedColors)));
  const pixels: Rgb[] = [];
  let transparentPixels = 0;
  const stride = Math.max(1, Math.floor(Math.sqrt((width * height) / 12000)));
  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 128) continue;
      pixels.push([data[i], data[i + 1], data[i + 2]]);
    }
  }
  for (let p = 0; p < width * height; p++) if (data[p * 4 + 3] < 128) transparentPixels++;
  if (!pixels.length) throw new Error("The image has no visible pixels.");

  let palette = medianCut(pixels, count);
  palette = palette.filter((p, index) =>
    palette.findIndex((other) => distance2(p, other) < 25) === index
  );
  if (palette.length === 1 && transparentPixels > 0) palette.push([255, 255, 255]);
  if (palette.length < 2) {
    throw new Error("Only one visible colour was found. Try an image with a contrasting foreground and background.");
  }

  const labels = new Uint8Array(width * height);
  labels.fill(255);
  for (let p = 0; p < width * height; p++) {
    const i = p * 4;
    if (data[i + 3] < 128) continue;
    const rgb: Rgb = [data[i], data[i + 1], data[i + 2]];
    let best = 0;
    let bestDistance = Infinity;
    for (let c = 0; c < palette.length; c++) {
      const d = distance2(rgb, palette[c]);
      if (d < bestDistance) {
        best = c;
        bestDistance = d;
      }
    }
    labels[p] = best;
  }

  let baseIndex = defaultBaseIndex(labels, width, height, palette.length);
  if (transparentPixels > width * height * 0.02) {
    const white = palette.findIndex((p) => p[0] > 245 && p[1] > 245 && p[2] > 245);
    if (white >= 0) baseIndex = white;
  }
  return { width, height, labels, palette, baseIndex, transparentPixels };
}

export function removeSmallRegions(
  mask: Uint8Array,
  width: number,
  height: number,
  minAreaPx: number,
): { mask: Uint8Array; removedPixels: number } {
  const clean = mask.slice();
  const visited = new Uint8Array(mask.length);
  const stack: number[] = [];
  let removedPixels = 0;
  for (let start = 0; start < clean.length; start++) {
    if (!clean[start] || visited[start]) continue;
    const region: number[] = [];
    visited[start] = 1;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      region.push(p);
      const x = p % width;
      const y = Math.floor(p / width);
      const neighbors = [
        x > 0 ? p - 1 : -1,
        x + 1 < width ? p + 1 : -1,
        y > 0 ? p - width : -1,
        y + 1 < height ? p + width : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && clean[n] && !visited[n]) {
          visited[n] = 1;
          stack.push(n);
        }
      }
    }
    if (region.length < minAreaPx) {
      for (const p of region) clean[p] = 0;
      removedPixels += region.length;
    }
  }
  return { mask: clean, removedPixels };
}
