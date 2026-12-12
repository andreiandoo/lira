import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { config } from '../config.js';
import { norm } from '../engine/text.js';

/** One line of the town halls' show tax registry (kept in DATA_DIR, never in the repo). */
export interface TaxRow {
  city?: string | null;
  commune?: string | null;
  tax_rate?: string | number | null;
}

export interface TownTax {
  town: string;
  pct: number;
}

const townKey = (s: string) => norm(s).replace(/^(comuna|municipiul|orasul) /, '');

/** Rates outside 0–20% are ignored; first line wins; Bucharest sectors become one "București" line (most common rate). */
export function buildTaxIndex(rows: TaxRow[]): Map<string, TownTax> {
  const out = new Map<string, TownTax>();
  const sectors: number[] = [];
  for (const r of rows) {
    const name = (r.city || r.commune || '').trim();
    const pct = Number(r.tax_rate);
    if (!name || !Number.isFinite(pct) || pct < 0 || pct > 20) continue;
    const key = townKey(name);
    if (/^sector \d$/.test(key)) {
      sectors.push(pct);
      continue;
    }
    if (!out.has(key)) out.set(key, { town: name, pct });
  }
  if (sectors.length) {
    const count = new Map<number, number>();
    for (const p of sectors) count.set(p, (count.get(p) ?? 0) + 1);
    const pct = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
    out.set('bucuresti', { town: 'București', pct });
  }
  return out;
}

let index: Map<string, TownTax> | null = null;

function load(): Map<string, TownTax> {
  if (index) return index;
  const file = join(config.dataDir, 'local-show-tax.json');
  try {
    index = existsSync(file) ? buildTaxIndex(JSON.parse(readFileSync(file, 'utf8')) as TaxRow[]) : new Map();
  } catch {
    console.warn('local show tax: registry file unreadable');
    index = new Map();
  }
  return index;
}

/** Rates we know that are not in the registry. */
const KNOWN: Record<string, number> = { timisoara: 0 };

export interface ShowTaxChoice {
  pct: number;
  source: string;
}

/** Show tax for a stop: yours, else the town hall's registry, else a known rate, else the default from settings. */
export function showTaxFor(city: string, own: number | null | undefined, fallbackPct: number, table: Map<string, TownTax> = load()): ShowTaxChoice {
  if (own != null && own >= 0) return { pct: own, source: 'pus de tine' };
  const hit = table.get(townKey(city));
  if (hit) return { pct: hit.pct, source: `primăria ${hit.town}, din registrul taxelor locale` };
  const known = KNOWN[townKey(city)];
  if (known !== undefined) return { pct: known, source: `cota cunoscută pentru ${city}` };
  return { pct: fallbackPct, source: 'cota implicită din setări' };
}
