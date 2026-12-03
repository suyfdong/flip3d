import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Vector = [number, number, number];

function key(point: Vector): string {
  return point.map((value) => Math.round(value * 1e5)).join(",");
}

export function capTriangularBoundaries(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const positions = geometry.getAttribute("position");
  const indices = geometry.getIndex();
  const edges = new Map<string, { from: string; to: string; a: Vector; b: Vector; count: number }>();
  const pointAt = (index: number): Vector => [positions.getX(index), positions.getY(index), positions.getZ(index)];

  const add = (aIndex: number, bIndex: number) => {
    const a = pointAt(aIndex);
    const b = pointAt(bIndex);
    const aKey = key(a);
    const bKey = key(b);
    const id = aKey < bKey ? `${aKey}|${bKey}` : `${bKey}|${aKey}`;
    const existing = edges.get(id);
    if (existing) existing.count++;
    else edges.set(id, { from: aKey, to: bKey, a, b, count: 1 });
  };
  const triangleCount = (indices?.count ?? positions.count) / 3;
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const a = indices ? indices.getX(triangle * 3) : triangle * 3;
    const b = indices ? indices.getX(triangle * 3 + 1) : triangle * 3 + 1;
    const c = indices ? indices.getX(triangle * 3 + 2) : triangle * 3 + 2;
    add(a, b);
    add(b, c);
    add(c, a);
  }

  const outgoing = new Map<string, { id: string; from: string; to: string; a: Vector; b: Vector }>();
  for (const [id, edge] of edges) {
    if (edge.count !== 1) continue;
    if (outgoing.has(edge.from)) return geometry;
    outgoing.set(edge.from, { id, ...edge });
  }
  if (outgoing.size === 0) return geometry;

  const capPositions: number[] = [];
  while (outgoing.size > 0) {
    const first = outgoing.values().next().value!;
    const loop = [first];
    let current = first;
    let closed = false;
    while (loop.length <= 3) {
      const next = outgoing.get(current.to);
      if (!next) break;
      outgoing.delete(current.from);
      if (next.to === first.from) {
        outgoing.delete(next.from);
        loop.push(next);
        closed = true;
        break;
      }
      loop.push(next);
      current = next;
    }
    if (!closed || loop.length !== 3) return geometry;
    const [a, b, c] = loop.map((edge) => edge.a);
    capPositions.push(...a, ...c, ...b);
  }

  const cap = new THREE.BufferGeometry();
  cap.setAttribute("position", new THREE.Float32BufferAttribute(capPositions, 3));
  const uvs = new Float32Array(capPositions.length / 3 * 2);
  cap.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  cap.computeVertexNormals();
  const merged = mergeGeometries([geometry, cap], false);
  cap.dispose();
  if (!merged) return geometry;
  geometry.dispose();
  return merged;
}
