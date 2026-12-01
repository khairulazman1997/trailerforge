// Island outlines from an Overpass `out geom` answer: closed ways become polygons, multipolygon relations have
// their member ways joined end to end into rings. Simplified (Douglas-Peucker) and rounded so the file stays
// small. Pure; scripts/build-maps.ts does the download.
import { findPlace } from './places';

type LatLon = { lat: number; lon: number };
type OsmWay = { type: 'way'; id: number; tags?: Record<string, string>; geometry?: LatLon[] };
type OsmRel = {
  type: 'relation';
  id: number;
  tags?: Record<string, string>;
  members?: { type: string; role: string; geometry?: LatLon[] }[];
};
export type OverpassAnswer = { elements: (OsmWay | OsmRel | { type: 'node' })[] };

type Pt = [number, number];
type Ring = Pt[];

const close = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;

// Joins line pieces into closed rings by their end points; pieces that never close are dropped
export function joinRings(pieces: Ring[]): Ring[] {
  const left = pieces.map((p) => p.slice());
  const rings: Ring[] = [];
  while (left.length) {
    let ring = left.shift()!;
    let grew = true;
    while (!close(ring[0]!, ring.at(-1)!) && grew) {
      grew = false;
      for (let k = 0; k < left.length; k++) {
        const p = left[k]!;
        const end = ring.at(-1)!;
        if (close(p[0]!, end)) ring = ring.concat(p.slice(1));
        else if (close(p.at(-1)!, end)) ring = ring.concat(p.slice(0, -1).reverse());
        else continue;
        left.splice(k, 1);
        grew = true;
        break;
      }
    }
    if (ring.length >= 4 && close(ring[0]!, ring.at(-1)!)) rings.push(ring);
  }
  return rings;
}

// Douglas-Peucker on a closed ring (tolerance in degrees)
export function simplify(ring: Ring, tol: number): Ring {
  if (ring.length <= 5) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  const stack: [number, number][] = [[0, ring.length - 1]];
  // A closed ring's two ends are the same point: split at the point farthest from it first
  let far = 1;
  let best = 0;
  for (let i = 1; i < ring.length - 1; i++) {
    const d = Math.hypot(ring[i]![0] - ring[0]![0], ring[i]![1] - ring[0]![1]);
    if (d > best) [best, far] = [d, i];
  }
  keep[far] = 1;
  stack.pop();
  stack.push([0, far], [far, ring.length - 1]);
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = ring[a]!;
    const [bx, by] = ring[b]!;
    const len = Math.hypot(bx - ax, by - ay) || 1e-12;
    let idx = -1;
    let dmax = 0;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = ring[i]!;
      const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
      if (d > dmax) [dmax, idx] = [d, i];
    }
    if (dmax > tol && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return ring.filter((_, i) => keep[i]);
}

const area = (r: Ring) =>
  r.reduce((s, [x, y], i) => (i ? s + (r[i - 1]![0] - x) * (r[i - 1]![1] + y) : s), 0) / 2;
// `area` is positive for counter-clockwise rings (lon/lat plane, north up). d3 wants outer rings clockwise and
// holes counter-clockwise; the other way round a ring means everything outside it
const wind = (r: Ring, outer: boolean) => (area(r) < 0 === outer ? r : r.slice().reverse());
const round = (r: Ring): Ring =>
  r.map(([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5]);
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export type DetailFeature = {
  type: 'Feature';
  properties: { key: string; name: string };
  geometry: { type: 'MultiPolygon'; coordinates: Ring[][] };
};

export function toDetail(
  answer: OverpassAnswer,
  tol = 0.00005,
): { type: 'FeatureCollection'; features: DetailFeature[] } {
  const features: DetailFeature[] = [];
  const pt = (g: LatLon): Pt => [g.lon, g.lat];
  for (const el of answer.elements) {
    if (el.type === 'node') continue;
    const tags = el.tags ?? {};
    const name = tags['name:en'] ?? tags['name'] ?? '';
    let outers: Ring[] = [];
    let inners: Ring[] = [];
    if (el.type === 'way') {
      const g = (el.geometry ?? []).map(pt);
      if (g.length >= 4 && close(g[0]!, g.at(-1)!)) outers = [g];
    } else {
      const ways = (role: string) =>
        (el.members ?? [])
          .filter((m) => m.type === 'way' && m.role === role && m.geometry)
          .map((m) => m.geometry!.map(pt));
      outers = joinRings([...ways('outer'), ...ways('')]);
      inners = joinRings(ways('inner'));
    }
    if (!outers.length) continue;
    const polys = outers.map((o) => {
      const holes = inners.filter((h) =>
        h.every(
          ([x, y]) =>
            x >= Math.min(...o.map((p) => p[0])) &&
            x <= Math.max(...o.map((p) => p[0])) &&
            y >= Math.min(...o.map((p) => p[1])) &&
            y <= Math.max(...o.map((p) => p[1])),
        ),
      );
      return [
        wind(round(simplify(o, tol)), true),
        ...holes.map((h) => wind(round(simplify(h, tol)), false)),
      ].filter((r) => r.length >= 4);
    });
    const known =
      findPlace(name) ??
      findPlace(tags['name'] ?? '') ??
      (tags['alt_name'] ? findPlace(tags['alt_name']) : undefined);
    features.push({
      type: 'Feature',
      properties: { key: known?.key ?? slug(name || `osm-${el.type}-${el.id}`), name },
      geometry: { type: 'MultiPolygon', coordinates: polys.filter((p) => p.length) },
    });
  }
  return { type: 'FeatureCollection', features };
}
