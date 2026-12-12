import type { Market } from '../data/market.js';
import { performerIn, type Performer, type PlanKind } from '../engine/performers.js';
import type { PlanInput } from '../engine/plan.js';
import type { ClaudeFields } from './claude.js';
import { REGIONS, regionIn } from '../engine/regions.js';
import { hasAny, hasWord, MONTHS_RO, norm } from '../engine/text.js';

/** What the rules understood from a free-text question. Free, no model. */
export interface Parsed {
  input: PlanInput | null;
  understood: string[];
  missing: string[];
  fields: {
    month: string | null;
    season: boolean;
    performer: Performer | null;
    kind: PlanKind | null;
    genre: string | null;
    cities: string[];
    nCities: number | null;
    region: string | null;
  };
}

const MONTH_ALIASES: [string, number][] = [
  ['ian', 1], ['feb', 2], ['mar', 3], ['apr', 4], ['iun', 6], ['iul', 7], ['aug', 8], ['sep', 9], ['sept', 9], ['oct', 10], ['noi', 11], ['nov', 11], ['dec', 12],
  ['january', 1], ['february', 2], ['march', 3], ['april', 4], ['may', 5], ['june', 6], ['july', 7], ['august', 8], ['september', 9], ['october', 10], ['november', 11], ['december', 12],
  ...MONTHS_RO.map((n, i) => [n, i + 1] as [string, number]),
];
const SEASONS: [string[], number][] = [[['primavara', 'primavera'], 3], [['vara'], 6], [['toamna'], 9], [['iarna'], 12]];

/** Genre words for concerts (whole words, first match wins). */
export const GENRE_WORDS: [string, string[]][] = [
  ['metal', ['metal', 'metalcore', 'heavy metal', 'thrash']],
  ['hip-hop', ['hip hop', 'hiphop', 'rap', 'trap', 'urban']],
  ['electronic', ['electronic', 'electronica', 'techno', 'house', 'edm', 'dnb', 'drum and bass', 'trance']],
  ['manele', ['manele', 'manea']],
  ['latin', ['reggaeton', 'latin', 'salsa', 'bachata']],
  ['soul-funk', ['soul', 'funk', 'r&b', 'rnb']],
  ['reggae', ['reggae', 'ska']],
  ['jazz', ['jazz', 'swing']],
  ['blues', ['blues']],
  ['folk', ['folk', 'folclor', 'muzica populara', 'populara', 'etno']],
  ['classical', ['clasica', 'simfonic', 'filarmonica', 'orchestra']],
  ['retro', ['retro', 'disco', 'anii 80', 'anii 90']],
  ['rock', ['rock', 'punk', 'alternative', 'indie', 'grunge']],
  ['pop', ['pop', 'muzica usoara']],
];
const KIND_WORDS: [PlanKind, string[]][] = [
  ['standup', ['stand up', 'standup', 'comedie', 'comedy', 'umor']],
  ['theater', ['teatru', 'piesa de teatru', 'piesa', 'spectacol de teatru']],
  ['concert', ['concert', 'concerte', 'recital']],
];
const CITY_ALIASES: Record<string, string> = { capitala: 'bucuresti', cluj: 'cluj napoca', 'targu mures': 'targu mures', 'tg mures': 'targu mures' };
const NOT_CITIES = new Set(['orase', 'oras', 'online', 'romania', 'toata tara', 'diverse', 'turneu', 'national', 'centru', 'mare']);
const NUMBER_WORDS: Record<string, number> = { doua: 2, doi: 2, trei: 3, patru: 4, cinci: 5, sase: 6, sapte: 7, opt: 8 };

export function bucketOf(text: string): string | null {
  const t = norm(text);
  for (const [k, words] of GENRE_WORDS) if (hasAny(t, words)) return k;
  return null;
}

function kindOf(text: string): PlanKind | null {
  const t = norm(text);
  for (const [k, words] of KIND_WORDS) if (hasAny(t, words)) return k;
  return null;
}

function yearFor(t: string, month: number, today: string): number {
  const y = t.match(/\b(20\d\d)\b/);
  if (y) return Number(y[1]);
  const [ty, tm] = today.split('-').map(Number);
  return month < tm ? ty + 1 : ty;
}

export function monthIn(text: string, today: string): { month: string | null; season: boolean } {
  const t = norm(text);
  for (const [w, n] of MONTH_ALIASES) {
    if (w.length < 3 || !hasWord(t, w)) continue;
    if (w === 'mai' && !/\b(in|luna|din|pe|prin) mai\b|\bmai 20\d\d\b/.test(t)) continue; // "mai" is also "more"
    return { month: `${yearFor(t, n, today)}-${String(n).padStart(2, '0')}`, season: false };
  }
  const iso = t.match(/\b(20\d\d) (\d{1,2})\b/);
  if (iso && Number(iso[2]) >= 1 && Number(iso[2]) <= 12) return { month: `${iso[1]}-${iso[2].padStart(2, '0')}`, season: false };
  for (const [words, n] of SEASONS) {
    if (!hasAny(t, words)) continue;
    const [ty, tm] = today.split('-').map(Number);
    const y = t.match(/\b(20\d\d)\b/) ? Number(t.match(/\b(20\d\d)\b/)![1]) : hasWord(t, 'anul viitor') ? ty + 1 : n < tm ? ty + 1 : ty;
    return { month: `${y}-${String(n).padStart(2, '0')}`, season: true };
  }
  return { month: null, season: false };
}

export function citiesIn(m: Market, text: string, exclude = ''): string[] {
  const t = norm(text);
  const ex = norm(exclude);
  const out: string[] = [];
  const add = (k: string) => {
    if (!out.includes(k) && !(ex && hasWord(ex, k))) out.push(k);
  };
  for (const [alias, key] of Object.entries(CITY_ALIASES)) if (hasWord(t, alias) && m.cities.has(key)) add(key);
  for (const key of m.cities.keys()) if (key.length >= 4 && !NOT_CITIES.has(key) && hasWord(t, key)) add(key);
  // "cluj napoca" already covers "cluj"; drop keys contained in a longer chosen key
  return out.filter((k) => !out.some((o) => o !== k && hasWord(o, k)));
}

function nCitiesIn(text: string): number | null {
  const mm = norm(text).match(/\b(\d{1,2}|doua|doi|trei|patru|cinci|sase|sapte|opt) (orase|oras|locatii|date|concerte|spectacole|opriri)\b/);
  if (!mm) return null;
  const n = NUMBER_WORDS[mm[1]] ?? Number(mm[1]);
  return n >= 1 && n <= 12 ? n : null;
}

export function buildInput(f: Parsed['fields']): PlanInput | null {
  if (!f.month || !(f.performer || f.genre || f.kind)) return null;
  return {
    month: f.month,
    performer: f.performer?.key,
    kind: f.performer ? undefined : f.kind ?? (f.genre ? 'concert' : undefined),
    genre: f.performer ? undefined : f.genre ?? undefined,
    cities: f.cities.length ? f.cities : undefined,
    nCities: f.nCities ?? undefined,
    region: f.cities.length ? undefined : f.region ?? undefined,
  };
}

export function describe(m: Market, f: Parsed['fields'], ai: Set<string> = new Set()): { understood: string[]; missing: string[] } {
  const tag = (k: string) => (ai.has(k) ? ' (AI)' : '');
  const understood: string[] = [];
  const missing: string[] = [];
  if (f.month) understood.push(`luna: ${f.month}${f.season ? ' (începutul anotimpului)' : ''}${tag('month')}`);
  else missing.push('luna');
  if (f.performer) understood.push(`${f.performer.type === 'trupă' ? 'trupa' : 'artist'}: ${f.performer.name}${tag('performer')}`);
  if (f.genre) understood.push(`gen: ${m.buckets[f.genre] ?? f.genre}${tag('genre')}`);
  if (f.kind && !f.performer) understood.push(`tip: ${f.kind === 'standup' ? 'stand-up' : f.kind === 'theater' ? 'teatru' : 'concert'}${tag('kind')}`);
  if (!f.performer && !f.genre && !f.kind) missing.push('artistul, trupa sau genul');
  if (f.cities.length) understood.push(`orașe: ${f.cities.map((k) => m.cities.get(k) ?? k).join(', ')}${tag('cities')}`);
  if (f.nCities) understood.push(`turneu: ${f.nCities} orașe${tag('nCities')}`);
  if (f.region) understood.push(`regiune: ${REGIONS.find((r) => r.key === f.region)?.label ?? f.region}${tag('region')}`);
  return { understood, missing };
}

export function parseRequest(m: Market, q: string, today: string): Parsed {
  const performer = performerIn(m, q);
  const without = performer ? norm(q).replace(norm(performer.name), ' ') : norm(q);
  const { month, season } = monthIn(q, today);
  const cities = citiesIn(m, without, performer?.name);
  const fields: Parsed['fields'] = {
    month,
    season,
    performer,
    kind: kindOf(without),
    genre: bucketOf(without),
    cities,
    nCities: nCitiesIn(q),
    region: cities.length ? null : regionIn(without)?.key ?? null,
  };
  const { understood, missing } = describe(m, fields);
  return { input: buildInput(fields), understood, missing, fields };
}

/**
 * Rules win where they found something; Claude only fills the gaps, and every value it gives is
 * checked against the data (an unknown performer or city is dropped). Lines it filled say "(AI)".
 */
export function completeWith(m: Market, parsed: Parsed, ai: ClaudeFields): Parsed {
  const f = { ...parsed.fields, cities: [...parsed.fields.cities] };
  const by = new Set<string>();
  if (!f.month && ai.month) (f.month = ai.month), by.add('month');
  if (!f.performer && ai.performer) {
    const p = performerIn(m, ai.performer);
    if (p && norm(p.name) === norm(ai.performer)) (f.performer = p), by.add('performer');
  }
  if (!f.kind && ai.kind) (f.kind = ai.kind), by.add('kind');
  if (!f.genre && ai.genre && m.buckets[ai.genre] !== undefined) (f.genre = ai.genre), by.add('genre');
  for (const name of ai.cities) {
    const key = norm(name);
    const hit = m.cities.has(key) ? key : [...m.cities.keys()].find((k) => k.startsWith(key + ' ') || key.startsWith(k + ' '));
    if (hit && !f.cities.includes(hit) && !(f.performer && hasWord(norm(f.performer.name), hit))) f.cities.push(hit), by.add('cities');
  }
  if (!f.nCities && ai.n_cities) (f.nCities = ai.n_cities), by.add('nCities');
  if (!f.region && !f.cities.length && ai.region) (f.region = ai.region), by.add('region');
  if (f.cities.length) f.region = null;
  const { understood, missing } = describe(m, f, by);
  return { input: buildInput(f), understood, missing, fields: f };
}
