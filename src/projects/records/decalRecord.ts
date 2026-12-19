import { FieldProblem, readObject } from './fieldReaders';

export type Pair = [number, number];
export type Triple = [number, number, number];
export interface HighlightPath {
  erase: boolean;
  radius: number;
  points: number[];
}
export interface DecalRecord {
  id: string;
  name: string;
  visible: boolean;
  camera: string;
  paths: HighlightPath[];
  center: Pair;
  extent: Pair;
  bounds: [number, number, number, number];
  face: number;
  point: Triple;
  up: Triple;
  scale: Pair;
  angle: number;
  edges: number[][];
  pulls: number[][];
}

export function readDecals(value: unknown, cameras: string[]): DecalRecord[] {
  const invalid = (): never => {
    throw new FieldProblem('decals');
  };
  const tuple = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
  if (!Array.isArray(value) || value.length > 128) return invalid();
  const seen = new Set<string>();
  return value.map((entry) => {
    const d = readObject(entry, 'decals') as unknown as DecalRecord;
    if (
      typeof d.id !== 'string' ||
      !d.id ||
      seen.has(d.id) ||
      typeof d.name !== 'string' ||
      d.name.length > 128 ||
      !cameras.includes(d.camera) ||
      typeof d.visible !== 'boolean' ||
      !Number.isSafeInteger(d.face) ||
      d.face < 0 ||
      !tuple(d.center, 2) ||
      !tuple(d.extent, 2) ||
      d.extent.some((x) => x <= 0) ||
      !tuple(d.bounds, 4) ||
      !tuple(d.point, 3) ||
      !tuple(d.up, 3) ||
      Math.abs(Math.hypot(...d.up) - 1) > 0.001 ||
      !tuple(d.scale, 2) ||
      d.scale.some((x) => x < 0.05 || x > 20) ||
      !Number.isFinite(d.angle) ||
      !Array.isArray(d.edges) ||
      d.edges.length !== 4 ||
      d.edges.some((e) => !tuple(e, 4) || e.some((x) => x < 0 || x > 1)) ||
      !Array.isArray(d.pulls) ||
      d.pulls.length > 64 ||
      d.pulls.some((p) => !tuple(p, 5) || p[4]! <= 0) ||
      !Array.isArray(d.paths) ||
      !d.paths.length ||
      d.paths.some(
        (p) =>
          !p ||
          typeof p.erase !== 'boolean' ||
          !Number.isFinite(p.radius) ||
          p.radius <= 0 ||
          !Array.isArray(p.points) ||
          !p.points.length ||
          p.points.length % 2 ||
          !p.points.every(Number.isFinite)
      )
    )
      return invalid();
    seen.add(d.id);
    return d;
  });
}
