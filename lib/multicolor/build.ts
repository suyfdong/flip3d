import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { signedArea, traceMask } from "@/lib/dxf/trace";
import type { Point2, Polyline } from "@/lib/dxf/write";
import { removeSmallRegions, rgbToHex, type QuantizedImage } from "./quantize";
import { analyzeGeometry } from "@/lib/repair/analyze";
import { capTriangularBoundaries } from "./geometry";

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

function splitSelfTouchingLoops(lines: Polyline[]): Polyline[] {
  const result: Polyline[] = [];
  for (const line of lines) {
    let path: Point2[] = [];
    let seen = new Map<string, number>();
    const emit = (points: Point2[]) => {
      if (points.length >= 3 && Math.abs(signedArea(points)) > 1e-10) {
        result.push({ points, closed: true });
      }
    };
    for (const point of line.points) {
      const key = `${point[0]},${point[1]}`;
      const repeatedAt = seen.get(key);
      if (repeatedAt !== undefined) {
        emit(path.slice(repeatedAt));
        path = [...path.slice(0, repeatedAt), point];
        seen = new Map(path.map((p, index) => [`${p[0]},${p[1]}`, index]));
      } else {
        seen.set(key, path.length);
        path.push(point);
      }
    }
    emit(path);
  }

  const contacts = new Map<string, Array<{ line: Polyline; index: number }>>();
  for (const line of result) {
    line.points.forEach((point, index) => {
      const key = `${point[0]},${point[1]}`;
      const list = contacts.get(key);
      if (list) list.push({ line, index });
      else contacts.set(key, [{ line, index }]);
    });
  }
  for (const touching of contacts.values()) {
    if (touching.length < 2) continue;
    for (const { line, index } of touching.slice(1)) {
      const points = line.points;
      const current = points[index];
      const previous = points[(index - 1 + points.length) % points.length];
      const next = points[(index + 1) % points.length];
      const incoming = [current[0] - previous[0], current[1] - previous[1]];
      const outgoing = [next[0] - current[0], next[1] - current[1]];
      const inLength = Math.hypot(incoming[0], incoming[1]);
      const outLength = Math.hypot(outgoing[0], outgoing[1]);
      if (!inLength || !outLength) continue;
      incoming[0] /= inLength;
      incoming[1] /= inLength;
      outgoing[0] /= outLength;
      outgoing[1] /= outLength;
      const sign = signedArea(points) > 0 ? 1 : -1;
      let nx = -incoming[1] * sign - outgoing[1] * sign;
      let ny = incoming[0] * sign + outgoing[0] * sign;
      const normalLength = Math.hypot(nx, ny);
      if (!normalLength) continue;
      nx /= normalLength;
      ny /= normalLength;
      points[index] = [current[0] + nx * 0.001, current[1] + ny * 0.001];
    }
  }
  return result;
}

function makePartMesh(
  shapes: THREE.Shape[],
  depth: number,
  color: string,
  slot: number,
  name: string,
): THREE.Mesh {
  const pieces = shapes.map((shape) => new THREE.ExtrudeGeometry(shape, {
    depth,
    steps: 1,
    bevelEnabled: false,
  }));
  const merged = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces, false);
  if (pieces.length > 1) pieces.forEach((piece) => piece.dispose());
  if (!merged) throw new Error("Could not combine the printable colour regions.");
  const geometry = capTriangularBoundaries(merged);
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
      polylines = splitSelfTouchingLoops(basePolylines(artWidth, baseHeight, holeY));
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
      polylines = splitSelfTouchingLoops(traced.map((line) => ({
        ...line,
        points: line.points.map(([x, y]) => [x - artWidth / 2, y - artHeight / 2 - extra / 2] as Point2),
      })));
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

  const invalid: string[] = [];
  object.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const issues = analyzeGeometry((child as THREE.Mesh).geometry);
    if (!issues.isManifold || issues.degenerateTriangles > 0) {
      invalid.push(`${child.name} (boundary ${issues.boundaryEdges}, non-manifold ${issues.nonManifoldEdges}, degenerate ${issues.degenerateTriangles})`);
    }
  });
  if (invalid.length > 0) {
    object.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      (child as THREE.Mesh).geometry.dispose();
      ((child as THREE.Mesh).material as THREE.Material).dispose();
    });
    throw new Error("Some colour regions are too intricate for a reliable print mesh. Try a larger width or keep tiny-island cleanup enabled.");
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
