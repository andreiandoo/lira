import type { Market, Show } from '../data/market.js';
import { getPerformer } from './performers.js';
import { findOpportunities } from './opportunities.js';
import { addDays, daysBetween } from './text.js';

export type AlertType = 'competitor' | 'competitor_soldout' | 'own_risk' | 'own_hot' | 'gap';
export type Severity = 'high' | 'medium' | 'info';

/** An alert before it is stored: `key` is stable, so the same situation is sent once. */
export interface AlertDraft {
  key: string;
  type: AlertType;
  severity: Severity;
  title: string;
  body: string;
  eventIds: number[];
  url: string | null;
}

export const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, info: 2 };
const MON = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'noi', 'dec'];
const ddlun = (d: string) => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`;
const pct = (x: number) => Math.round(x * 100);

/** What is worth telling the people who follow this performer, today. */
export function alertDrafts(m: Market, key: string): AlertDraft[] {
  const p = getPerformer(m, key);
  if (!p) return [];
  const today = m.today;
  const out: AlertDraft[] = [];
  const ownIds = new Set(p.shows.map((s) => s.id));
  const ownUp = p.shows.filter((s) => s.day >= today);
  const same = (s: Show) => (p.bucket ? s.music && s.bucket === p.bucket : s.kind === p.kind);
  const comps = m.shows.filter((s) => s.day >= today && !s.multiDay && !ownIds.has(s.id) && same(s));

  for (const show of ownUp) {
    for (const c of comps) {
      if (c.cityKey !== show.cityKey) continue;
      const gap = Math.abs(daysBetween(show.day, c.day));
      if (gap > 3) continue;
      if (show.capacity && c.capacity && (c.capacity < show.capacity * 0.5 || c.capacity > show.capacity * 2)) continue;
      out.push({
        key: `comp:${p.key}:${show.id}:${c.id}`,
        type: 'competitor',
        severity: gap === 0 ? 'high' : 'medium',
        title: `Concurență în ${show.city}: ${c.title}`,
        body: `${ddlun(c.day)}, la ${gap === 0 ? 'aceeași dată' : gap === 1 ? 'o zi' : gap + ' zile'} de concertul ${p.name} din ${ddlun(show.day)}${c.venue ? `, la ${c.venue.name}` : ''}.`,
        eventIds: [c.id, show.id],
        url: c.url,
      });
      if (c.fill !== null && c.fill >= 0.9) {
        out.push({
          key: `so:${p.key}:${c.id}`,
          type: 'competitor_soldout',
          severity: 'info',
          title: `Concurentul din ${c.city} e aproape sold-out`,
          body: `${c.title} (${ddlun(c.day)}) are ${pct(c.fill)}% din locuri vândute: cererea din oraș e mare.`,
          eventIds: [c.id],
          url: c.url,
        });
      }
    }
    const left = daysBetween(today, show.day);
    if (show.fill !== null && show.fill < 0.45 && left <= 21) {
      out.push({
        key: `risk:${show.id}`,
        type: 'own_risk',
        severity: 'high',
        title: `${show.city}, ${ddlun(show.day)}: vânzări sub 45%`,
        body: `${pct(show.fill)}% din locuri vândute cu ${left} ${left === 1 ? 'zi' : 'zile'} înainte${show.perDay ? `, ~${Math.round(show.perDay * 10) / 10} bilete pe zi` : ''}. O campanie în oraș ar ajuta.`,
        eventIds: [show.id],
        url: show.url,
      });
    }
    if (show.fill !== null && show.fill >= 0.9 && !show.soldOut) {
      out.push({
        key: `hot:${show.id}`,
        type: 'own_hot',
        severity: 'info',
        title: `${show.city}, ${ddlun(show.day)}: aproape sold-out`,
        body: `${pct(show.fill)}% din locuri vândute. Poți anunța o a doua dată în același oraș.`,
        eventIds: [show.id],
        url: show.url,
      });
    }
  }

  if (p.bucket) {
    const yearAgo = addDays(today, -365);
    const played = new Set(p.shows.filter((s) => s.day >= yearAgo).map((s) => s.cityKey));
    const g = findOpportunities(m, { genre: p.bucket }).gaps.find((x) => x.strong && !played.has(x.cityKey));
    if (g) {
      out.push({
        key: `gap:${p.key}:${g.cityKey}:${today.slice(0, 7)}`,
        type: 'gap',
        severity: 'info',
        title: `Oportunitate: ${g.city}`,
        body: `Concertele ${g.genre} din ${g.city} s-au umplut în medie ${pct(g.fill)}% (${g.past} în 6 luni), iar în următoarele 60 de zile ${g.ahead === 0 ? 'nu e anunțat niciunul' : g.ahead === 1 ? 'e anunțat unul' : `sunt anunțate ${g.ahead}`}. ${p.name} n-a cântat acolo în ultimul an.`,
        eventIds: g.evidence.slice(-10),
        url: null,
      });
    }
  }
  // One alert per key, even when two of my shows meet the same competitor.
  return [...new Map(out.map((a) => [a.key, a])).values()];
}
