// One-time: downloads island outlines around Singapore from OpenStreetMap (Overpass API) and writes
// data/maps/detail.json for the maps (commit it; rendering never goes online). © OpenStreetMap contributors, ODbL.
//   pnpm --filter @trailerforge/shorts build:maps
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { toDetail, type OverpassAnswer } from '../src/maps/osm';
import { appRoot } from './stage';

// South, west, north, east: Singapore, its southern islands, Johor Strait, Batam
const BBOX = '1.05,103.55,1.50,104.15';
const QUERY = `[out:json][timeout:180];
(
  way["place"~"^(island|islet)$"](${BBOX});
  relation["place"~"^(island|islet)$"](${BBOX});
);
out geom;`;

const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: {
    'content-type': 'application/x-www-form-urlencoded',
    'user-agent': 'TrailerForge Shorts map builder',
  },
  body: `data=${encodeURIComponent(QUERY)}`,
});
if (!res.ok)
  throw new Error(`Overpass answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
const detail = toDetail((await res.json()) as OverpassAnswer);
const out = path.join(appRoot, 'data/maps/detail.json');
writeFileSync(out, `${JSON.stringify(detail)}\n`);
const names = detail.features.map((f) => f.properties.key);
console.log(
  `${out}: ${detail.features.length} islands (${names.slice(0, 12).join(', ')}${names.length > 12 ? '…' : ''})`,
);
