// Places a [map] can name: where they are, how much ground a view of them takes in (km across the frame), and
// what they are. Countries match Natural Earth names (filled as shapes); islets too small for the map data are
// drawn as dots of land at their real size. Pure: the script checker uses it to refuse unknown places.
//
// Coordinates from Wikipedia and OpenStreetMap (checked 2026-12-01). Add a place here to use it in scripts.
export type PlaceKind = 'country' | 'region' | 'city' | 'island' | 'islet' | 'spot';

export type Place = {
  key: string;
  label: string;
  lon: number;
  lat: number;
  // Ground shown across the frame when the map is on this place, in km (islets: wide enough to show the city's
  // coast too, or the map is just sea)
  span: number;
  kind: PlaceKind;
  // Natural Earth country name, for filling a country's shape
  country?: string;
  // Islets: radius in km, drawn as a dot of land
  r?: number;
  aliases?: string[];
};

export const PLACES: Place[] = [
  { key: 'southeast-asia', label: 'Southeast Asia', lon: 110, lat: 6, span: 4200, kind: 'region' },
  {
    key: 'singapore',
    label: 'Singapore',
    lon: 103.8198,
    lat: 1.3521,
    span: 46,
    kind: 'country',
    country: 'Singapore',
    aliases: ['singapura', 'temasek', 'pulau ujong', 'singapore island'],
  },
  {
    key: 'malaysia',
    label: 'Malaysia',
    lon: 102.3,
    lat: 3.8,
    span: 900,
    kind: 'country',
    country: 'Malaysia',
  },
  {
    key: 'indonesia',
    label: 'Indonesia',
    lon: 113.9,
    lat: -1.5,
    span: 4200,
    kind: 'country',
    country: 'Indonesia',
  },
  {
    key: 'japan',
    label: 'Japan',
    lon: 138.25,
    lat: 36.2,
    span: 2200,
    kind: 'country',
    country: 'Japan',
  },
  {
    key: 'china',
    label: 'China',
    lon: 104.2,
    lat: 35.9,
    span: 5000,
    kind: 'country',
    country: 'China',
  },
  {
    key: 'kusu',
    label: 'Kusu Island',
    lon: 103.8611,
    lat: 1.2228,
    span: 9,
    kind: 'islet',
    r: 0.17,
    aliases: ['kusu island', 'pulau tembakul', 'peak island'],
  },
  {
    key: 'st-johns',
    label: "St John's Island",
    lon: 103.8478,
    lat: 1.22,
    span: 9,
    kind: 'islet',
    r: 0.35,
    aliases: ["st john's island", 'pulau sakijang bendera'],
  },
  {
    key: 'lazarus',
    label: 'Lazarus Island',
    lon: 103.8556,
    lat: 1.2236,
    span: 9,
    kind: 'islet',
    r: 0.3,
    aliases: ['lazarus island', 'pulau sakijang pelepah'],
  },
  {
    key: 'sisters-islands',
    label: "Sisters' Islands",
    lon: 103.834,
    lat: 1.214,
    span: 9,
    kind: 'islet',
    r: 0.12,
    aliases: ["sisters' islands", 'sisters islands', 'pulau subar'],
  },
  {
    key: 'sentosa',
    label: 'Sentosa',
    lon: 103.8303,
    lat: 1.2494,
    span: 7,
    kind: 'island',
    aliases: ['sentosa island', 'pulau blakang mati'],
  },
  {
    key: 'pulau-ubin',
    label: 'Pulau Ubin',
    lon: 103.958,
    lat: 1.413,
    span: 11,
    kind: 'island',
    aliases: ['ubin'],
  },
  {
    key: 'pulau-tekong',
    label: 'Pulau Tekong',
    lon: 104.05,
    lat: 1.41,
    span: 11,
    kind: 'island',
    aliases: ['tekong'],
  },
  {
    key: 'jurong-island',
    label: 'Jurong Island',
    lon: 103.699,
    lat: 1.265,
    span: 13,
    kind: 'island',
  },
  {
    key: 'singapore-river',
    label: 'Singapore River',
    lon: 103.8545,
    lat: 1.2868,
    span: 4,
    kind: 'spot',
    aliases: ['singapore river mouth', 'river mouth'],
  },
  { key: 'marina-bay', label: 'Marina Bay', lon: 103.8607, lat: 1.2834, span: 5, kind: 'spot' },
  {
    key: 'redhill',
    label: 'Redhill',
    lon: 103.8199,
    lat: 1.2804,
    span: 6,
    kind: 'spot',
    aliases: ['bukit merah'],
  },
  { key: 'changi', label: 'Changi', lon: 103.9915, lat: 1.3644, span: 12, kind: 'spot' },
  {
    key: 'johor-bahru',
    label: 'Johor Bahru',
    lon: 103.7414,
    lat: 1.4927,
    span: 25,
    kind: 'city',
    aliases: ['jb'],
  },
  { key: 'batam', label: 'Batam', lon: 104.0305, lat: 1.0828, span: 40, kind: 'island' },
  { key: 'bintan', label: 'Bintan', lon: 104.48, lat: 1.08, span: 70, kind: 'island' },
  {
    key: 'malacca',
    label: 'Malacca',
    lon: 102.2501,
    lat: 2.1896,
    span: 40,
    kind: 'city',
    aliases: ['melaka'],
  },
  {
    key: 'kuala-lumpur',
    label: 'Kuala Lumpur',
    lon: 101.6869,
    lat: 3.139,
    span: 40,
    kind: 'city',
    aliases: ['kl'],
  },
  { key: 'jakarta', label: 'Jakarta', lon: 106.8456, lat: -6.2088, span: 60, kind: 'city' },
];

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/[-_]+/g, ' ').trim();

const INDEX = new Map<string, Place>();
for (const p of PLACES)
  for (const n of [p.key, p.label, ...(p.aliases ?? [])]) INDEX.set(norm(n), p);

export const findPlace = (name: string): Place | undefined => INDEX.get(norm(name));

// The closest known names, for "did you mean"
export function nearPlaces(name: string, n = 3): string[] {
  const q = norm(name);
  return PLACES.map((p) => ({
    k: p.key,
    d: p.key.includes(q) || q.includes(p.key) ? 0 : 1 + Math.abs(p.key.length - q.length),
  }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((x) => x.k);
}
