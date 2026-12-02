import * as THREE from "three";
import { signedArea, traceMask } from "@/lib/dxf/trace";
import type { Point2, Polyline } from "@/lib/dxf/write";
import { removeSmallRegions, rgbToHex, type QuantizedImage } from "./quantize";

export type MulticolorOptions = {
  widthMM: number;
  baseMM: number;
  raisedMM: number;
  nozzleMM: number;
  baseIndex: number;
  colors: string[];
  keyringHole: boolean;
  cleanup: boolean;
};

export type MulticolorPart = {
  slot: number;
  name: string;
  color: string;
  role: "base" | "artwork";
  sourceIndex: number;
  triangles: number;
  polylines: Polyline[];
};

export type MulticolorModel = {
  object: THREE.Group;
  parts: MulticolorPart[];
  triangles: number;
  sizeMM: [number, number, number];
  removedPixels: number;
};

export const MULTICOLOR_DEFAULTS = {
  widthMM: 100,
  baseMM: 2,
  raisedMM: 0.8,
  nozzleMM: 0.4,
  keyringHole: false,
  cleanup: true,
};

const KEYRING_RADIUS_MM = 2.5;
const KEYRING_EXTRA_MM = 12;

function pointInPolygon(point: Point2, polygon: Point2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [x, y] = point;
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function shapesFromLoops(polylines: Polyline[]): THREE.Shape[] {
  const outers = polylines.filter((p) => signedArea(p.points) > 0);
  const holes = polylines.filter((p) => signedArea(p.points) < 0);
  return outers.map((outer) => {
    const shape = new THREE.Shape(outer.points.map(([x, y]) => new THREE.Vector2(x, y)));
    const owned = holes
      .filter((hole) => pointInPolygon(hole.points[0], outer.points))
      .sort((a, b) => Math.abs(signedArea(b.points)) - Math.abs(signedArea(a.points)));
    for (const hole of owned) {
      shape.holes.push(new THREE.Path(hole.points.map(([x, y]) => new THREE.Vector2(x, y))));
    }
    return shape;
  });
}

function material(color: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.68, metalness: 0 });
}

function makePartMesh(
  shapes: THREE.Shape[],
  depth: number,
  color: string,
  slot: number,
  name: string,
): THREE.Mesh {
  const geometry = new THREE.ExtrudeGeometry(shapes, {
    depth,
    steps: 1,
    bevelEnabled: false,
  });
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material(color));
  mesh.name = name;
  mesh.userData.keepColor = true;
  mesh.userData.printColor = color;
  mesh.userData.filamentSlot = slot;
  return mesh;
}

function basePolylines(width: number, height: number, holeY: number | null): Polyline[] {
  const polylines: Polyline[] = [{
    closed: true,
    points: [
      [-width / 2, -height / 2],
      [width / 2, -height / 2],
      [width / 2, height / 2],
      [-width / 2, height / 2],
    ],
  }];
  if (holeY !== null) {
    const points: Point2[] = [];
    for (let i = 0; i < 48; i++) {
      const a = -Math.PI * 2 * i / 48;
      points.push([Math.cos(a) * KEYRING_RADIUS_MM, holeY + Math.sin(a) * KEYRING_RADIUS_MM]);
    }
    polylines.push({ points, closed: true });
  }
  return polylines;
}

export function buildMulticolorModel(
  image: QuantizedImage,
  opts: MulticolorOptions,
): MulticolorModel {
  if (opts.widthMM < 20 || opts.baseMM < 0.4 || opts.raisedMM < 0.2) {
    throw new Error("Use a width of at least 20 mm and thicker print layers.");
  }
  if (opts.baseIndex < 0 || opts.baseIndex >= image.palette.length) {
    throw new Error("Choose one of the detected colours as the base.");
  }
  if (opts.colors.length !== image.palette.length) {
    throw new Error("The colour palette changed. Reload the image and try again.");
  }

  const artWidth = opts.widthMM;
  const artHeight = image.height / image.width * artWidth;
  const extra = opts.keyringHole ? KEYRING_EXTRA_MM : 0;
  const baseHeight = artHeight + extra;
  const holeY = opts.keyringHole ? artHeight / 2 : null;
  const object = new THREE.Group();
  object.name = "Flip3D multicolor print";
  object.userData.upAxis = "z";
  const parts: MulticolorPart[] = [];
  let removedPixels = 0;

  const ordered = [
    opts.baseIndex,
    ...image.palette.map((_, i) => i).filter((i) => i !== opts.baseIndex),
  ];
  let artworkParts = 0;
  for (let slot = 0; slot < ordered.length; slot++) {
    const sourceIndex = ordered[slot];
    const color = opts.colors[sourceIndex].toLowerCase();
    const isBase = sourceIndex === opts.baseIndex;
    let polylines: Polyline[];
    let shapes: THREE.Shape[];

    if (isBase) {
      polylines = basePolylines(artWidth, baseHeight, holeY);
      shapes = shapesFromLoops(polylines);
    } else {
      const mask = new Uint8Array(image.labels.length);
      for (let i = 0; i < mask.length; i++) if (image.labels[i] === sourceIndex) mask[i] = 1;
      const pixelsPerMM = image.width / artWidth;
      const minFeaturePx = opts.nozzleMM * pixelsPerMM;
      const minAreaPx = opts.cleanup ? Math.max(1, Math.ceil(2 * minFeaturePx * minFeaturePx)) : 1;
      const cleaned = removeSmallRegions(mask, image.width, image.height, minAreaPx);
      removedPixels += cleaned.removedPixels;
      const traced = traceMask(cleaned.mask, image.width, image.height, {
        widthMM: artWidth,
        minAreaPx,
        simplifyPx: 0.75,
      });
      polylines = traced.map((line) => ({
        ...line,
        points: line.points.map(([x, y]) => [x - artWidth / 2, y - artHeight / 2 - extra / 2] as Point2),
      }));
      shapes = shapesFromLoops(polylines);
      if (!shapes.length) continue;
      artworkParts++;
    }

    const name = `Filament ${slot + 1} ${isBase ? "Base" : rgbToHex(image.palette[sourceIndex])}`;
    const mesh = makePartMesh(shapes, isBase ? opts.baseMM : opts.raisedMM, color, slot + 1, name);
    if (!isBase) mesh.position.z = opts.baseMM;
    object.add(mesh);
    const triangles = (mesh.geometry.getIndex()?.count ?? mesh.geometry.getAttribute("position").count) / 3;
    parts.push({
      slot: slot + 1,
      name,
      color,
      role: isBase ? "base" : "artwork",
      sourceIndex,
      triangles,
      polylines,
    });
  }

  if (!artworkParts) {
    object.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    });
    throw new Error("Every visible pixel is assigned to the base colour. Choose a different base colour.");
  }

  object.updateMatrixWorld(true);
  return {
    object,
    parts,
    triangles: parts.reduce((sum, p) => sum + p.triangles, 0),
    sizeMM: [artWidth, baseHeight, opts.baseMM + opts.raisedMM],
    removedPixels,
  };
}
