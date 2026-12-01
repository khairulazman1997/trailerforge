// A flat map in the explainer-channel look: pale sea, cream land, one country in red, spaced-out labels.
// Natural Earth 1:10m country shapes (public domain) through world-atlas.
import { geoBounds, geoMercator, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countries10m from 'world-atlas/countries-10m.json';
import { HEIGHT, WIDTH } from '../format';
import { theme } from './theme';

const C = theme.colour;
const topo = countries10m as unknown as Topology<{
  countries: GeometryCollection<{ name: string }>;
}>;
const world = feature(topo, topo.objects.countries) as FeatureCollection<
  Geometry,
  { name: string }
>;

export type Place = { name: string; lon: number; lat: number };

// The map frames [west, south, east, north] across the full width; the height follows the 9:16 frame
export function MapView({
  bounds,
  highlight,
  labels = [],
  pins = [],
  islands = [],
  centre = 0.5,
}: {
  bounds: [number, number, number, number];
  highlight: string;
  labels?: Place[];
  pins?: Place[];
  // Places too small for the 1:10m data, drawn as dots of land
  islands?: (Place & { r: number })[];
  // Where the middle of the bounds sits, as a share of the frame's height
  centre?: number;
}) {
  const [w, s, e, n] = bounds;
  const box: Feature = {
    type: 'Feature',
    properties: {},
    // d3 takes outer rings clockwise; the other way round would mean the whole world outside the box
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [w, s],
          [w, n],
          [e, n],
          [e, s],
          [w, s],
        ],
      ],
    },
  };
  const proj = geoMercator().fitWidth(WIDTH, box);
  // Centre the bounds vertically in the portrait frame
  const [, cy] = proj([(w + e) / 2, (s + n) / 2])!;
  proj.translate([proj.translate()[0], proj.translate()[1] + HEIGHT * centre - cy]);
  const path = geoPath(proj);
  // Only countries near the view: shapes crossing the date line (Kiribati, the Maldives' bounds…) would
  // otherwise be drawn across the whole frame at this zoom
  const pad = Math.max(e - w, n - s) * 2;
  const near = world.features.filter((f) => {
    const [[fw, fs], [fe, fn]] = geoBounds(f);
    return fe - fw < 180 && fw < e + pad && fe > w - pad && fs < n + pad && fn > s - pad;
  });
  const at = (p: Place) => proj([p.lon, p.lat])!;
  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      style={{ position: 'absolute', inset: 0, background: C.sea }}
    >
      <defs>
        <pattern id="waves" width="28" height="28" patternUnits="userSpaceOnUse">
          <path
            d="M0 14 Q7 10 14 14 T28 14"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.18"
            strokeWidth="2"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#waves)" />
      {near.map((f, k) => (
        <path
          key={k}
          d={path(f) ?? ''}
          fill={f.properties.name === highlight ? C.red : C.land}
          stroke={f.properties.name === highlight ? '#a3001f' : C.landEdge}
          strokeWidth={3}
          style={{ filter: 'drop-shadow(0 6px 0 rgba(0,0,0,0.12))' }}
        />
      ))}
      {islands.map((p, k) => {
        const [x, y] = at(p);
        return (
          <circle key={k} cx={x} cy={y} r={p.r} fill={C.red} stroke="#a3001f" strokeWidth={3} />
        );
      })}
      {labels.map((p, k) => {
        const [x, y] = at(p);
        return (
          <text
            key={k}
            x={x}
            y={y}
            textAnchor="middle"
            fontFamily={theme.font.text}
            fontWeight={800}
            fontSize={40}
            letterSpacing={10}
            fill={p.name === highlight ? C.white : '#6b6255'}
          >
            {p.name.toUpperCase()}
          </text>
        );
      })}
      {pins.map((p, k) => {
        const [x, y] = at(p);
        return (
          <g
            key={k}
            transform={`translate(${x},${y})`}
            style={{ filter: 'drop-shadow(0 8px 6px rgba(0,0,0,0.35))' }}
          >
            <path
              d="M0 0 C-12 -26 -34 -40 -34 -64 A34 34 0 1 1 34 -64 C34 -40 12 -26 0 0 Z"
              fill={C.ink}
            />
            <circle cx={0} cy={-64} r={13} fill={C.white} />
          </g>
        );
      })}
    </svg>
  );
}
