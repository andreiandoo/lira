import type { Market } from '../data/market.js';
import { hasWord, norm } from './text.js';

export interface Region {
  key: string;
  label: string;
  aliases: string[];
  counties: string[];
}

/** Historical regions as people say them. "Ardeal" is the broad sense (incl. Crișana and Maramureș). */
export const REGIONS: Region[] = [
  { key: 'ardeal', label: 'Ardeal', aliases: ['ardeal', 'ardealul', 'ardealului', 'transilvania', 'transilvaniei'],
    counties: ['alba', 'bistrita nasaud', 'brasov', 'cluj', 'covasna', 'harghita', 'hunedoara', 'mures', 'sibiu', 'salaj', 'bihor', 'maramures', 'satu mare'] },
  { key: 'banat', label: 'Banat', aliases: ['banat', 'banatul', 'banatului'], counties: ['timis', 'caras severin', 'arad'] },
  { key: 'moldova', label: 'Moldova', aliases: ['moldova', 'moldovei'], counties: ['suceava', 'botosani', 'neamt', 'iasi', 'bacau', 'vaslui', 'vrancea', 'galati'] },
  { key: 'muntenia', label: 'Muntenia', aliases: ['muntenia', 'munteniei', 'valahia', 'tara romaneasca'],
    counties: ['arges', 'dambovita', 'prahova', 'buzau', 'braila', 'ialomita', 'calarasi', 'giurgiu', 'teleorman', 'ilfov', 'bucuresti'] },
  { key: 'oltenia', label: 'Oltenia', aliases: ['oltenia', 'olteniei'], counties: ['dolj', 'gorj', 'mehedinti', 'olt', 'valcea'] },
  { key: 'dobrogea', label: 'Dobrogea', aliases: ['dobrogea', 'dobrogei', 'litoral', 'litoralul', 'la mare'], counties: ['constanta', 'tulcea'] },
];

const COUNTY_REGION = new Map<string, string>();
for (const r of REGIONS) for (const c of r.counties) COUNTY_REGION.set(c, r.key);

/** Fallback when a city has no venue with a county: county seats and big towns. */
const CITY_COUNTY: Record<string, string> = {
  bucuresti: 'bucuresti', 'cluj napoca': 'cluj', timisoara: 'timis', iasi: 'iasi', constanta: 'constanta', brasov: 'brasov', sibiu: 'sibiu',
  oradea: 'bihor', craiova: 'dolj', galati: 'galati', 'targu mures': 'mures', arad: 'arad', suceava: 'suceava', bacau: 'bacau', ploiesti: 'prahova',
  'baia mare': 'maramures', pitesti: 'arges', 'alba iulia': 'alba', bistrita: 'bistrita nasaud', botosani: 'botosani', braila: 'braila', buzau: 'buzau',
  resita: 'caras severin', calarasi: 'calarasi', 'sfantu gheorghe': 'covasna', targoviste: 'dambovita', giurgiu: 'giurgiu', 'targu jiu': 'gorj',
  'miercurea ciuc': 'harghita', deva: 'hunedoara', slobozia: 'ialomita', 'drobeta turnu severin': 'mehedinti', 'piatra neamt': 'neamt', slatina: 'olt',
  'satu mare': 'satu mare', zalau: 'salaj', alexandria: 'teleorman', tulcea: 'tulcea', vaslui: 'vaslui', 'ramnicu valcea': 'valcea', focsani: 'vrancea',
  mamaia: 'constanta', costinesti: 'constanta', 'eforie nord': 'constanta', neptun: 'constanta', mangalia: 'constanta', voluntari: 'ilfov',
  otopeni: 'ilfov', sinaia: 'prahova', sighisoara: 'mures', petrosani: 'hunedoara', medias: 'sibiu', hunedoara: 'hunedoara', roman: 'neamt',
};

function countyKey(c: string | null): string {
  const n = norm(c).replace(/^(judetul|municipiul) /, '');
  return n === 'bucharest' ? 'bucuresti' : n;
}

/** First region named in the text, as a whole word. */
export function regionIn(text: string): Region | null {
  const t = norm(text);
  for (const r of REGIONS) if (r.aliases.some((a) => hasWord(t, a))) return r;
  return null;
}

const cache = new WeakMap<Market, Map<string, string>>();

/** cityKey -> region key, by the counties of the city's venues (majority vote), else the fallback table. */
export function cityRegions(m: Market): Map<string, string> {
  const hit = cache.get(m);
  if (hit) return hit;
  const votes = new Map<string, Map<string, number>>();
  for (const v of m.venues.values()) {
    const r = COUNTY_REGION.get(countyKey(v.county));
    if (!v.cityKey || !r) continue;
    const vv = votes.get(v.cityKey) ?? new Map<string, number>();
    vv.set(r, (vv.get(r) ?? 0) + 1);
    votes.set(v.cityKey, vv);
  }
  const out = new Map<string, string>();
  for (const city of m.cities.keys()) {
    const vv = votes.get(city);
    if (vv) out.set(city, [...vv.entries()].sort((a, b) => b[1] - a[1])[0][0]);
    else if (CITY_COUNTY[city]) out.set(city, COUNTY_REGION.get(CITY_COUNTY[city])!);
  }
  cache.set(m, out);
  return out;
}

export function regionOfCity(m: Market, cityKey: string): string | null {
  return cityRegions(m).get(cityKey) ?? null;
}
