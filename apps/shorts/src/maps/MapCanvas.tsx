// A flat map with a camera: starts on one place and flies to another, fills countries or islands, draws a dashed
// route and drops pins, with a scale bar. Land from Natural Earth 1:10m (public domain) plus, when built, island
// outlines from OpenStreetMap (data/maps/detail.json, © OpenStreetMap contributors, ODbL); islets too small for
// either are dots of land at their real size. Styles pass a palette and draw their own pins and labels.
import { geoBounds, geoMercator, geoPath, type GeoProjection } from 'd3-geo';
import { interpolateZoom } from 'd3-interpolate';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { ReactNode } from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countries10m from 'world-atlas/countries-10m.json';
import detail from '../../data/maps/detail.json';
import { HEIGHT, WIDTH } from '../format';
import type { Place } from './places';

const topo = countries10m as unknown as Topology<{
  countries: GeometryCollection<{ name: string }>;
}>;
const world = feature(topo, topo.objects.countries) as FeatureCollection<
  Geometry,
  { name: string }
>;
const islands = detail as unknown as FeatureCollection<Geometry, { key: string; name: string }>;
const bounds = new Map(world.features.map((f) => [f, geoBounds(f)]));
const singapore = world.features.find((f) => f.properties.name === 'Singapore');
const islandBounds = new Map(islands.features.map((f) => [f, geoBounds(f)]));
export const hasDetail = islands.features.length > 0;

export type MapPalette = {
  sea: string;
  land: string;
  coast: string;
  fill: string;
  fillCoast: string;
  route: string;
  label: string;
  font: string;
  // Extra drawing over the sea (eg. wave hatching), behind the land
  seaPattern?: ReactNode;
};

// `ly`: where the pin's label goes, relative to the pin (negative = above); chosen so labels do not overlap each
// other or the title
export type PinDraw = (p: {
  place: Place;
  x: number;
  y: number;
  t: number;
  ly: number;
}) => ReactNode;

const LABEL_H = 56;
const TITLE_ZONE = 340;
const labelW = (p: Place) => p.label.length * 27 + 60;

// `obstacles`: other text already on the map (country names) that labels must also keep off
export function placeLabels(
  pts: { place: Place; x: number; y: number }[],
  obstacles: { x0: number; x1: number; y0: number; y1: number }[] = [],
): number[] {
  // Labels keep off every pin as well as each other
  const boxes: { x0: number; x1: number; y0: number; y1: number }[] = [
    ...pts.map(({ x, y }) => ({ x0: x - 24, x1: x + 24, y0: y - 90, y1: y + 8 })),
    ...obstacles,
  ];
  return pts.map(({ place, x, y }) => {
    const w = labelW(place);
    const fits = (ly: number) => {
      const b = { x0: x - w / 2, x1: x + w / 2, y0: y + ly, y1: y + ly + LABEL_H };
      return b.y0 > TITLE_ZONE &&
        !boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)
        ? b
        : null;
    };
    for (const ly of [-150, 40, -210, 100, -270, 160]) {
      const b = fits(ly);
      if (b) {
        boxes.push(b);
        return ly;
      }
    }
    return -150;
  });
}

const R = 6371;
// Where the map's centre sits on the frame (a little above the middle, clear of captions)
const CY = HEIGHT * 0.46;

function projection(lon: number, lat: number, span: number): GeoProjection {
  const scale = (WIDTH * R * Math.cos((lat * Math.PI) / 180)) / span;
  return (
    geoMercator()
      .center([lon, lat])
      .scale(scale)
      .translate([WIDTH / 2, CY])
      // Geometry clipped to just past the frame: zoomed in, whole coastlines would otherwise run to hundreds of
      // thousands of pixels, and Chromium then captured some video frames before they were drawn (repeated tiles)
      .clipExtent([
        [-200, -200],
        [WIDTH + 200, HEIGHT + 200],
      ])
  );
}

// Mercator y of a latitude, to move the camera evenly
const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const unmerc = (y: number) => (Math.atan(Math.exp(y)) * 360) / Math.PI - 90;

// A view that shows a place and every point given (pins, route), with a margin
export function fitView(base: Place, points: Place[]): Place {
  const all = [base, ...points];
  if (all.length < 2) return base;
  const lons = all.map((p) => p.lon);
  const ys = all.map((p) => merc(p.lat));
  const lon = (Math.min(...lons) + Math.max(...lons)) / 2;
  const lat = unmerc((Math.min(...ys) + Math.max(...ys)) / 2);
  const kmX = (Math.max(...lons) - Math.min(...lons)) * 111.32 * Math.cos((lat * Math.PI) / 180);
  const kmY =
    (((Math.max(...ys) - Math.min(...ys)) * 180) / Math.PI) *
    111.32 *
    Math.cos((lat * Math.PI) / 180);
  // Points within the middle 70% across and 45% down (clear of the title and captions)
  const span = Math.max(base.span, kmX / 0.7, (kmY / 0.45) * (WIDTH / HEIGHT));
  return { ...base, lon, lat, span };
}

// The camera's path from one view to another: a smooth zoom-and-pan (van Wijk and Nuij, as in d3-zoom) on the
// Mercator plane, so it pulls back while it travels and dives in at the end instead of crossing empty sea zoomed in
export function cameraAt(
  from: Place,
  to: Place,
  t: number,
): { lon: number; lat: number; span: number } {
  const deg = Math.PI / 180;
  // View widths in radians of longitude (the Mercator plane's unit)
  const width = (p: Place) => p.span / (R * Math.cos(p.lat * deg));
  const path = interpolateZoom(
    [from.lon * deg, merc(from.lat), width(from)],
    [to.lon * deg, merc(to.lat), width(to)],
  );
  const [x, y, w] = path(t);
  const lat = unmerc(y);
  return { lon: x / deg, lat, span: w * R * Math.cos(lat * deg) };
}

export function useMapCamera(from: Place, to: Place | undefined, duration: number) {
  const frame = useCurrentFrame();
  // How far into the beat the camera has settled (pins and route start then)
  const settle = to ? duration * 0.62 : duration * 0.1;
  if (!to) return { lon: from.lon, lat: from.lat, span: from.span, settle };
  const t = interpolate(frame, [duration * 0.06, duration * 0.62], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  return { ...cameraAt(from, to, t), settle };
}

// A round distance about a quarter of the frame wide
function scaleBar(span: number): { km: number; frac: number } {
  const target = span / 4;
  const p = 10 ** Math.floor(Math.log10(target));
  const km = [1, 2, 5, 10]
    .map((m) => m * p)
    .reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
  return { km, frac: km / span };
}

export function MapCanvas({
  from,
  to,
  pins = [],
  route = [],
  fill = [],
  labels = [],
  duration,
  palette,
  drawPin,
}: {
  from: Place;
  to?: Place;
  pins?: Place[];
  route?: Place[];
  fill?: Place[];
  labels?: Place[];
  duration: number;
  palette: MapPalette;
  drawPin: PinDraw;
}) {
  const frame = useCurrentFrame();
  // The view ends on `to` (or stays on `from`), widened to show every pin and route point
  const extra = [...pins, ...route];
  const end = fitView(to ?? from, extra);
  const cam = useMapCamera(to ? from : end, to ? end : undefined, duration);
  const proj = projection(cam.lon, cam.lat, cam.span);
  const path = geoPath(proj);
  // Shapes near the view only (shapes crossing the date line would otherwise cover the frame)
  const kmPerDeg = 111.32;
  const halfW = cam.span / kmPerDeg / Math.max(0.2, Math.cos((cam.lat * Math.PI) / 180));
  const halfH = (cam.span * (HEIGHT / WIDTH)) / kmPerDeg;
  const near = ([[w, s], [e, n]]: [[number, number], [number, number]]) =>
    e - w < 180 &&
    w < cam.lon + halfW &&
    e > cam.lon - halfW &&
    s < cam.lat + halfH &&
    n > cam.lat - halfH;
  // With detailed island outlines, they replace Natural Earth's (much coarser) Singapore
  const lands = world.features.filter(
    (f) => near(bounds.get(f)!) && !(hasDetail && f.properties.name === 'Singapore'),
  );
  const isles = islands.features.filter((f) => near(islandBounds.get(f)!));
  const filled = new Set(fill.map((p) => p.country ?? p.key));
  // Filling Singapore fills every detailed island in it (those inside its Natural Earth bounds)
  const sgBounds = singapore && geoBounds(singapore);
  const inSingapore = (f: Feature) => {
    if (!sgBounds) return false;
    const [[w, s], [e, n]] = islandBounds.get(f as never) ?? [
      [0, 0],
      [0, 0],
    ];
    return (
      w >= sgBounds[0][0] - 0.01 &&
      e <= sgBounds[1][0] + 0.01 &&
      s >= sgBounds[0][1] - 0.03 &&
      n <= sgBounds[1][1] + 0.01
    );
  };
  const isFilled = (name: string, f?: Feature) =>
    filled.has(name) || (!!f && filled.has('Singapore') && inSingapore(f));
  const after = frame - cam.settle;
  const fillIn = interpolate(after, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Route: a curve through the places, drawn on after the camera settles
  const pts = route.map((p) => proj([p.lon, p.lat])!);
  let d = '';
  pts.forEach(([x, y], k) => {
    if (k === 0) d = `M${x},${y}`;
    else {
      const [px, py] = pts[k - 1]!;
      const mx = (px + x) / 2 - (y - py) * 0.18;
      const my = (py + y) / 2 + (x - px) * 0.18;
      d += ` Q${mx},${my} ${x},${y}`;
    }
  });
  const routeLen = pts
    .slice(1)
    .reduce((a, [x, y], k) => a + Math.hypot(x - pts[k]![0], y - pts[k]![1]) * 1.1, 0);
  const draw = interpolate(after, [4, 34], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.quad),
  });
  const bar = scaleBar(cam.span);

  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      style={{ position: 'absolute', inset: 0, background: palette.sea }}
    >
      {palette.seaPattern}
      {lands.map((f, k) => {
        const on = isFilled(f.properties.name);
        return (
          <path
            key={k}
            d={path(f) ?? ''}
            fill={on ? palette.fill : palette.land}
            fillOpacity={on ? 0.35 + 0.65 * fillIn : 1}
            stroke={on ? palette.fillCoast : palette.coast}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        );
      })}
      {isles.map((f, k) => {
        const on = isFilled(f.properties.key, f);
        return (
          <path
            key={`i${k}`}
            d={path(f) ?? ''}
            fill={on ? palette.fill : palette.land}
            stroke={on ? palette.fillCoast : palette.coast}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        );
      })}
      {/* Islets: dots of land at their real size (at least a few pixels) */}
      {[...new Set([...pins, ...route, ...labels, ...fill, from, ...(to ? [to] : [])])]
        .filter((p) => p.kind === 'islet' && p.r && !isles.some((f) => f.properties.key === p.key))
        .map((p) => {
          const [x, y] = proj([p.lon, p.lat])!;
          const r = Math.max(5, (p.r! / cam.span) * WIDTH);
          const on = isFilled(p.key);
          return (
            <ellipse
              key={p.key}
              cx={x}
              cy={y}
              rx={r * 1.25}
              ry={r * 0.8}
              fill={on ? palette.fill : palette.land}
              stroke={on ? palette.fillCoast : palette.coast}
              strokeWidth={2}
            />
          );
        })}
      {route.length > 1 && (
        <path
          d={d}
          fill="none"
          stroke={palette.route}
          strokeWidth={7}
          strokeLinecap="round"
          strokeDasharray={`${routeLen * draw} ${routeLen}`}
        />
      )}
      {route.length > 1 && draw > 0 && (
        <path
          d={d}
          fill="none"
          stroke={palette.sea}
          strokeWidth={3}
          strokeDasharray="14 12"
          strokeOpacity={0.9}
          style={{ clipPath: 'none' }}
        />
      )}
      {/* A filled place keeps a white label only while the view is close enough for the label to sit on it */}
      {labels.map((p) => {
        const [x, y] = proj([p.lon, p.lat])!;
        if (x < -200 || x > WIDTH + 200 || y < -100 || y > HEIGHT + 100) return null;
        return (
          <text
            key={p.key}
            x={x}
            y={y}
            textAnchor="middle"
            fontFamily={palette.font}
            fontWeight={700}
            fontSize={38}
            letterSpacing={9}
            fill={isFilled(p.country ?? p.key) && cam.span < p.span * 2 ? '#ffffff' : palette.label}
          >
            {p.label.toUpperCase()}
          </text>
        );
      })}
      {(() => {
        const at = pins.map((p) => {
          const [x, y] = proj([p.lon, p.lat])!;
          return { place: p, x, y };
        });
        // Country names drawn on the map (38 px, spaced letters) are obstacles too
        const names = labels.map((p) => {
          const [x, y] = proj([p.lon, p.lat])!;
          const w = p.label.length * 34;
          // With room around it: ribbons are tilted and should read as separate
          return { x0: x - w / 2 - 20, x1: x + w / 2 + 20, y0: y - 60, y1: y + 40 };
        });
        const ly = placeLabels(at, names);
        return at.map((a, k) => (
          <g key={a.place.key}>{drawPin({ ...a, t: after - k * 6, ly: ly[k]! })}</g>
        ));
      })()}
      <g transform={`translate(${70}, ${370})`} fontFamily={palette.font} fill={palette.label}>
        <rect width={bar.frac * WIDTH} height={8} y={0} fill={palette.label} />
        <rect
          width={(bar.frac * WIDTH) / 2}
          height={8}
          y={0}
          fill={palette.land}
          stroke={palette.label}
          strokeWidth={2}
        />
        <text y={-14} fontSize={26} fontWeight={600}>
          {bar.km >= 1 ? `${bar.km} km` : `${bar.km * 1000} m`}
        </text>
        {hasDetail && (
          <text y={40} fontSize={20} fontWeight={500} opacity={0.8}>
            © OpenStreetMap contributors
          </text>
        )}
      </g>
    </svg>
  );
}
