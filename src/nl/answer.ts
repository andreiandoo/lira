import { KIND_PLURAL } from '../engine/performers.js';
import type { PlanResult } from '../engine/plan.js';
import { dayLabel } from '../engine/text.js';
import { claudeRewrite, rememberRewrite } from './claude.js';

/** The answer as Markdown, written from the plan alone. No model. */
export function answerText(r: PlanResult): string {
  const L: string[] = [];
  const who = r.performer?.name ?? `${r.anchor.kind === 'concert' ? 'Un concert' : 'Un spectacol'} (${r.anchor.label})`;
  const plural = KIND_PLURAL[r.anchor.kind];
  L.push(`**${who}, ${r.monthLabel}**`);
  L.push(`Am comparat cu ${r.comparables.total} ${r.anchor.label} din ultimele luni și cele anunțate; ${r.comparables.measured} au vânzări măsurate.`);
  const chosen = r.cities.filter((c) => r.chosen.includes(c.key));
  if (chosen.length) {
    L.push('', '**Orașe**');
    for (const c of chosen) L.push(`- ${c.city} (scor ${c.score}/100): ${c.why}${c.thin ? ' (date puține)' : ''}.`);
  }
  const halls = r.schedule.filter((s) => s.venue);
  if (halls.length) {
    L.push('', '**Săli**');
    for (const s of halls) {
      const v = (r.venues[s.key] ?? []).find((x) => x.id === s.venue!.id);
      L.push(`- ${s.city}: ${s.venue!.name}${s.venue!.capacity ? ` (${s.venue!.capacity} locuri)` : ''}${v && v.fit !== 'necunoscut' ? `, ${v.fit}` : ''}.`);
    }
  }
  L.push('', '**Date**');
  for (const s of r.schedule) {
    const avoid = (r.dates[s.key]?.conflicts ?? []).map((c) => dayLabel(c.day));
    L.push(`- ${s.city}: ${s.day ? `propus ${dayLabel(s.day)}` : 'nicio vineri sau sâmbătă liberă'}${avoid.length ? `; de evitat ${avoid.join(', ')}` : '; nicio suprapunere cunoscută'}.`);
  }
  if (r.nationalBig.length) L.push(`- În țară, în aceeași lună: ${r.nationalBig.length} festivaluri sau spectacole mari.`);
  const std = r.prices.rows.find((p) => p.kind === 'standard');
  if (std) {
    L.push('', '**Preț**');
    L.push(`- Bilet standard la ${plural} comparabile: ${std.p25} / ${std.median} / ${std.p75} lei (sfertul de jos / mijlocul / sfertul de sus, din ${std.shows}).`);
    if (r.prices.recommendation) L.push(`- Recomandare: **${r.prices.recommendation.low}–${r.prices.recommendation.high} lei**, după ${r.prices.recommendation.basis}.`);
    if (r.performer?.usualPrice) L.push(`- Prețul tău obișnuit până acum: ${r.performer.usualPrice} lei.`);
  }
  if (r.caveats.length) {
    L.push('', '**Limitele datelor**');
    for (const c of r.caveats) L.push(`- ${c}`);
  }
  return L.join('\n');
}

/** Every number in a text ("1.234", "12,5" count as one number each). */
export function numbersIn(s: string): string[] {
  return (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.'));
}

/** Numbers in `text` that do not appear in `source`. */
export function inventedNumbers(source: string, text: string): string[] {
  const allowed = new Set(numbersIn(source));
  return [...new Set(numbersIn(text).filter((n) => !allowed.has(n)))];
}

export interface Answer {
  text: string;
  by: 'reguli' | 'AI';
  note?: string;
}

/** Claude rewrites the template; any new number throws the rewrite away. */
export async function polish(template: string): Promise<Answer> {
  const r = await claudeRewrite(template);
  if (!r) return { text: template, by: 'reguli' };
  if ('error' in r) return { text: template, by: 'reguli', note: r.error };
  const invented = inventedNumbers(template, r.text);
  if (invented.length) return { text: template, by: 'reguli', note: `rescrierea avea cifre noi (${invented.slice(0, 5).join(', ')}): păstrat textul din date` };
  rememberRewrite(template, r.text);
  return { text: r.text, by: 'AI' };
}
