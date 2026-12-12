/** Text and number helpers used everywhere. Dates are "YYYY-MM-DD" strings in Europe/Bucharest. */

export function norm(s: string | null | undefined): string {
  if (!s) return '';
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[şș]/g, 's')
    .replace(/[ţț]/g, 't')
    .replace(/[^a-z0-9&+]+/g, ' ')
    .trim();
}

/** Whole-word (or whole-phrase) match on normalized text. */
export function hasWord(hay: string, phrase: string): boolean {
  if (!phrase) return false;
  return (' ' + hay + ' ').includes(' ' + phrase + ' ');
}

export function hasAny(hay: string, phrases: readonly string[]): string | null {
  for (const p of phrases) if (hasWord(hay, p)) return p;
  return null;
}

export function quantile(sorted: number[], q: number): number | null {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function median(xs: number[]): number | null {
  return quantile([...xs].sort((a, b) => a - b), 0.5);
}

export function round(n: number | null | undefined, step = 1): number | null {
  if (n === null || n === undefined || !Number.isFinite(n)) return null;
  const digits = Math.max(0, -Math.floor(Math.log10(step)));
  return Number((Math.round(n / step) * step).toFixed(digits));
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export const MONTHS_RO = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
const DAYS_RO = ['dum', 'lun', 'mar', 'mie', 'joi', 'vin', 'sâm'];

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS_RO[m - 1]} ${y}`;
}

export function weekday(day: string): number {
  return new Date(day + 'T00:00:00Z').getUTCDay();
}

export function dayLabel(day: string): string {
  const d = new Date(day + 'T00:00:00Z');
  return `${DAYS_RO[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS_RO[d.getUTCMonth()].slice(0, 3)}`;
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);
}

/** Today in Europe/Bucharest. */
export function todayRo(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
