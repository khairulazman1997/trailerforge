import { geoArea } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import { parseScript } from '../script/parse';
import { fitView } from './MapCanvas';
import { joinRings, simplify, toDetail, type OverpassAnswer } from './osm';
import { findPlace, PLACES } from './places';

const g = (pts: [number, number][]) => pts.map(([lon, lat]) => ({ lon, lat }));
const signedArea = (r: [number, number][]) =>
  r.reduce((s, [x, y], i) => (i ? s + (r[i - 1]![0] - x) * (r[i - 1]![1] + y) : s), 0) / 2;

describe('places', () => {
  it('finds places by key, label and alias, any case', () => {
    expect(findPlace('Kusu')?.key).toBe('kusu');
    expect(findPlace('Pulau Tembakul')?.key).toBe('kusu');
    expect(findPlace('bukit-merah')?.key).toBe('redhill');
    expect(findPlace("St John's Island")?.key).toBe('st-johns');
    expect(findPlace('Atlantis')).toBeUndefined();
  });
  it('has unique keys and sensible coordinates', () => {
    expect(new Set(PLACES.map((p) => p.key)).size).toBe(PLACES.length);
    for (const p of PLACES) {
      expect(Math.abs(p.lat)).toBeLessThan(60);
      expect(p.span).toBeGreaterThan(0);
    }
  });
  it('refuses unknown places in a script, with suggestions', () => {
    const s = parseScript('[map singapore pins=kusu,sentosa,atlantis] hi');
    expect(s.errors[0]?.message).toMatch(/^no place "atlantis" on the map \(did you mean/);
  });
});

describe('fitView', () => {
  it('widens the view to show every point', () => {
    const river = findPlace('singapore-river')!;
    const kusu = findPlace('kusu')!;
    const v = fitView(river, [river, kusu]);
    expect(v.span).toBeGreaterThan(river.span);
    expect(v.lat).toBeGreaterThan(kusu.lat);
    expect(v.lat).toBeLessThan(river.lat);
    expect(fitView(river, [])).toEqual(river);
  });
});

describe('OpenStreetMap outlines', () => {
  it('joins split coastline pieces into rings, either way round', () => {
    const rings = joinRings([
      [
        [0, 0],
        [1, 0],
      ],
      [
        [1, 1],
        [1, 0],
      ],
      [
        [1, 1],
        [0, 1],
        [0, 0],
      ],
      [
        [5, 5],
        [6, 6],
      ],
    ]);
    expect(rings).toHaveLength(1);
    expect(rings[0]).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ]);
  });

  it('simplifies a wiggly ring but keeps its shape', () => {
    const ring: [number, number][] = Array.from({ length: 201 }, (_, i) => {
      const a = (i / 200) * Math.PI * 2;
      return [Math.cos(a) + (i % 2) * 1e-6, Math.sin(a)];
    });
    const out = simplify(ring, 0.001);
    expect(out.length).toBeLessThan(80);
    expect(out[0]).toEqual(ring[0]);
    expect(out.at(-1)).toEqual(ring.at(-1));
  });

  it('turns ways and multipolygons into islands, named after known places, wound for d3', () => {
    const answer: OverpassAnswer = {
      elements: [
        {
          type: 'way',
          id: 1,
          tags: { place: 'islet', name: 'Pulau Tembakul', 'name:en': 'Kusu Island' },
          geometry: g([
            [103.86, 1.222],
            [103.862, 1.222],
            [103.862, 1.224],
            [103.86, 1.224],
            [103.86, 1.222],
          ]),
        },
        {
          type: 'relation',
          id: 2,
          tags: { place: 'island', name: 'Pulau Ujong', 'name:en': 'Singapore Island' },
          members: [
            {
              type: 'way',
              role: 'outer',
              geometry: g([
                [103.6, 1.2],
                [104.0, 1.2],
                [104.0, 1.45],
              ]),
            },
            {
              type: 'way',
              role: 'outer',
              geometry: g([
                [103.6, 1.2],
                [103.6, 1.45],
                [104.0, 1.45],
              ]),
            },
            {
              type: 'way',
              role: 'inner',
              geometry: g([
                [103.8, 1.3],
                [103.82, 1.3],
                [103.82, 1.32],
                [103.8, 1.3],
              ]),
            },
          ],
        },
        {
          type: 'way',
          id: 3,
          tags: { place: 'island', name: 'Open' },
          geometry: g([
            [1, 1],
            [2, 2],
          ]),
        },
        { type: 'node' },
      ],
    };
    const d = toDetail(answer);
    expect(d.features.map((f) => f.properties.key)).toEqual(['kusu', 'singapore']);
    const [outer, hole] = d.features[1]!.geometry.coordinates[0]!;
    // Outer rings clockwise, holes counter-clockwise (d3's convention): d3 sees small islands, not the world
    expect(signedArea(outer!)).toBeLessThan(0);
    expect(signedArea(hole!)).toBeGreaterThan(0);
    for (const f of d.features) expect(geoArea(f as never)).toBeLessThan(0.001);
  });
});

describe('map camera', () => {
  it('pulls back while travelling and lands exactly on the target', async () => {
    const { cameraAt } = await import('./MapCanvas');
    const sea = findPlace('southeast-asia')!;
    const sg = findPlace('singapore')!;
    expect(cameraAt(sea, sg, 0).span).toBeCloseTo(sea.span, 0);
    const end = cameraAt(sea, sg, 1);
    expect(end.lon).toBeCloseTo(sg.lon, 4);
    expect(end.lat).toBeCloseTo(sg.lat, 4);
    expect(end.span).toBeCloseTo(sg.span, 1);
    // Halfway in time the view still shows the target (no zoomed-in crossing of empty sea)
    for (const t of [0.3, 0.5, 0.7]) {
      const c = cameraAt(sea, sg, t);
      expect(Math.abs(c.lon - sg.lon) * 111 * Math.cos((c.lat * Math.PI) / 180)).toBeLessThan(
        c.span * 0.5,
      );
    }
  });
});
