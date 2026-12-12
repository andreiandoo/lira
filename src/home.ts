import { readFileSync } from 'node:fs';
import type { Market, Show } from './data/market.js';
import { median, norm, round } from './engine/text.js';

/** County name (normalized) -> two-letter code. */
const COUNTY_CODE: Record<string, string> = {
  bucuresti: 'B', cluj: 'CJ', timis: 'TM', iasi: 'IS', constanta: 'CT', brasov: 'BV', sibiu: 'SB', bihor: 'BH', dolj: 'DJ', galati: 'GL',
  mures: 'MS', arad: 'AR', suceava: 'SV', bacau: 'BC', prahova: 'PH', maramures: 'MM', arges: 'AG', ilfov: 'IF', alba: 'AB',
  'bistrita nasaud': 'BN', botosani: 'BT', braila: 'BR', buzau: 'BZ', 'caras severin': 'CS', calarasi: 'CL', covasna: 'CV',
  dambovita: 'DB', giurgiu: 'GR', gorj: 'GJ', harghita: 'HR', hunedoara: 'HD', ialomita: 'IL', mehedinti: 'MH', neamt: 'NT', olt: 'OT',
  'satu mare': 'SM', salaj: 'SJ', teleorman: 'TR', tulcea: 'TL', vaslui: 'VS', valcea: 'VL', vrancea: 'VN',
};

/** Seat towns, for cities whose venues carry no county. */
const SEAT_CODE: Record<string, string> = {
  bucuresti: 'B', 'cluj napoca': 'CJ', timisoara: 'TM', iasi: 'IS', constanta: 'CT', brasov: 'BV', sibiu: 'SB', oradea: 'BH', craiova: 'DJ',
  galati: 'GL', 'targu mures': 'MS', arad: 'AR', suceava: 'SV', bacau: 'BC', ploiesti: 'PH', 'baia mare': 'MM', pitesti: 'AG', buftea: 'IF',
  'alba iulia': 'AB', bistrita: 'BN', botosani: 'BT', braila: 'BR', buzau: 'BZ', resita: 'CS', calarasi: 'CL', 'sfantu gheorghe': 'CV',
  targoviste: 'DB', giurgiu: 'GR', 'targu jiu': 'GJ', 'miercurea ciuc': 'HR', deva: 'HD', slobozia: 'IL', 'drobeta turnu severin': 'MH',
  'piatra neamt': 'NT', slatina: 'OT', 'satu mare': 'SM', zalau: 'SJ', alexandria: 'TR', tulcea: 'TL', vaslui: 'VS', 'ramnicu valcea': 'VL',
  focsani: 'VN', mamaia: 'CT', mangalia: 'CT', voluntari: 'IF', otopeni: 'IF', sinaia: 'PH', sighisoara: 'MS', medias: 'SB', roman: 'NT',
};

export const HOME_GENRES = ['rock', 'electronic', 'pop', 'classical', 'jazz', 'hip-hop', 'manele', 'folk'] as const;

const TYPE_LABEL: Record<string, string> = {
  concert: 'concerte', theater: 'teatru', kids: 'copii', festival: 'festivaluri', film: 'film', standup: 'stand-up', classical: 'muzică clasică',
  sport: 'sport', dance: 'dans', workshop: 'ateliere', party: 'party', musical: 'musical', 'food-drink': 'gastronomie', circus: 'circ',
  wellness: 'wellness', charity: 'caritabil', conference: 'conferințe', exhibition: 'expoziții', outdoor: 'outdoor', seasonal: 'sezoniere', fair: 'târguri',
};

/** [events, measured tickets sold, median price, events with a price, mean price] */
type GenreRow = [number, number, number | null, number, number | null];

export interface CountyData {
  top: [string, number][];
  bySold: boolean;
  fill: number | null;
  g: Record<string, GenreRow>;
  up: Record<string, number[]>;
}

export interface HomeData {
  at: string;
  t0: string;
  total: number;
  fillRo: number;
  live: true;
  D: Record<string, CountyData>;
}

const countyCode = (c: string | null) => COUNTY_CODE[norm(c).replace(/^(judetul|municipiul) /, '').replace(/^bucharest$/, 'bucuresti')] ?? null;

/** One price per show: the median ticket price in lei, plausible values only. */
function showPrice(s: Show): number | null {
  const list = s.prices.standard?.length ? s.prices.standard : Object.values(s.prices).flat();
  return median(list.filter((p) => p >= 10 && p <= 3000));
}

const genreOf = (s: Show) => (s.bucket === 'metal' ? 'rock' : s.bucket);
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

const cache = new WeakMap<Market, HomeData>();

/** Per-county aggregates for the public front page. Only counts, prices and fills: no event, organizer or person. */
export function homeData(m: Market): HomeData {
  const hit = cache.get(m);
  if (hit) return hit;

  // city -> county, by majority of its venues, else the seat table
  const votes = new Map<string, Map<string, number>>();
  for (const v of m.venues.values()) {
    const code = countyCode(v.county);
    if (!code || !v.cityKey) continue;
    const vv = votes.get(v.cityKey) ?? new Map<string, number>();
    vv.set(code, (vv.get(code) ?? 0) + 1);
    votes.set(v.cityKey, vv);
  }
  const cityCode = (key: string) => {
    const vv = votes.get(key);
    return vv ? [...vv.entries()].sort((a, b) => b[1] - a[1])[0][0] : SEAT_CODE[key] ?? null;
  };

  const by = new Map<string, Show[]>();
  for (const s of m.shows) {
    const code = countyCode(s.venue?.county ?? null) ?? cityCode(s.cityKey);
    if (!code) continue;
    by.set(code, [...(by.get(code) ?? []), s]);
  }

  const isConcert = (s: Show) => s.kind === 'concert' || s.kind === 'festival' || (s.kind === 'other' && s.music);
  const fills = (xs: Show[]) => xs.filter((s) => s.past && isConcert(s) && s.fill !== null).map((s) => s.fill!);

  const D: Record<string, CountyData> = {};
  for (const [code, shows] of by) {
    const kinds = new Map<string, { n: number; sold: number }>();
    for (const s of shows) {
      const k = s.kind !== 'other' ? s.kind : s.music ? 'concert' : null;
      if (!k || !TYPE_LABEL[k]) continue;
      const e = kinds.get(k) ?? { n: 0, sold: 0 };
      e.n++;
      e.sold += s.sold;
      kinds.set(k, e);
    }
    const soldSum = [...kinds.values()].reduce((a, e) => a + e.sold, 0);
    const bySold = soldSum >= 300;
    const base = bySold ? soldSum : [...kinds.values()].reduce((a, e) => a + e.n, 0);
    const top = [...kinds.entries()]
      .map(([k, e]) => [TYPE_LABEL[k], Math.round((100 * (bySold ? e.sold : e.n)) / Math.max(1, base))] as [string, number])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    const g: Record<string, GenreRow> = {};
    const up: Record<string, number[]> = {};
    for (const gen of ['all', ...HOME_GENRES]) {
      const xs = gen === 'all' ? shows : shows.filter((s) => genreOf(s) === gen);
      if (!xs.length) continue;
      const prices = xs.map(showPrice).filter((p): p is number => p !== null);
      g[gen] = [
        xs.length,
        xs.reduce((a, s) => a + s.sold, 0),
        round(median(prices), 0.1),
        prices.length,
        prices.length ? round(prices.reduce((a, p) => a + p, 0) / prices.length, 0.1) : null,
      ];
      const days = [...new Set(xs.filter((s) => !s.past && isConcert(s)).map((s) => daysFrom(m.today, s.day)))].sort((a, b) => a - b);
      if (days.length) up[gen] = days;
    }
    const f = fills(shows);
    D[code] = { top, bySold, fill: f.length >= 3 ? round(median(f), 0.01) : null, g, up };
  }

  const out: HomeData = {
    at: String(m.meta.generated_at ?? m.today).slice(0, 10),
    t0: m.today,
    total: m.shows.length,
    fillRo: round(median(fills(m.shows)), 0.01) ?? 0.58,
    live: true,
    D,
  };
  cache.set(m, out);
  return out;
}

const templates = new Map<string, string>();

/** The front page with live data in its JSON block (`<` escaped so the data cannot close the script tag). */
export function renderHome(file: string, data: HomeData | null): string {
  const template = templates.get(file) ?? readFileSync(file, 'utf8');
  templates.set(file, template);
  if (!data) return template;
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return template.replace(/(<script type="application\/json" id="lira-data">)[\s\S]*?(<\/script>)/, (_, a, b) => a + json + b);
}
