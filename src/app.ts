import { config } from './config.js';
import { buildMarket, type Market } from './data/market.js';
import { startRefresh } from './data/source.js';
import { cityGeo } from './engine/geo.js';
import { addDays } from './engine/text.js';
import { planShow } from './engine/plan.js';
import { answerText, polish } from './nl/answer.js';
import { claudeEnabled, claudeReadRequest } from './nl/claude.js';
import { completeWith, parseRequest } from './nl/parse.js';

let market: Market | null = null;
let ready: Promise<void> | null = null;
const onLoad: ((m: Market) => void)[] = [];
/** Runs after every data refresh (alerts are scanned there). */
export const afterMarketLoad = (f: (m: Market) => void) => onLoad.push(f);

/** Loads the market once and keeps it fresh in the background. */
export function initMarket(): Promise<void> {
  ready ??= startRefresh((s) => {
    const t0 = Date.now();
    market = buildMarket(s.records, s.source, s.loadedAt);
    console.log(`[date] ${market.shows.length} spectacole încărcate (${s.source}) în ${Date.now() - t0} ms`);
    for (const f of onLoad) {
      try { f(market); } catch (e) { console.error(e); }
    }
  });
  return ready;
}

export function getMarket(): Market {
  if (!market) throw new Error('Datele se încarcă încă.');
  return market;
}

/** Shows the planner works with. */
export const PLANNED_KINDS = ['concert', 'standup', 'theater'] as const;

export function overview(m: Market = getMarket()) {
  const until = addDays(m.today, 90);
  const geo = cityGeo(m);
  const perCity = new Map<string, number>();
  const byKind: Record<string, number> = {};
  let upcoming90 = 0;
  for (const s of m.shows) {
    if (s.day < m.today || s.day > until) continue;
    upcoming90++;
    byKind[s.kind] = (byKind[s.kind] ?? 0) + 1;
    if ((PLANNED_KINDS as readonly string[]).includes(s.kind) && s.cityKey) perCity.set(s.cityKey, (perCity.get(s.cityKey) ?? 0) + 1);
  }
  const liveCities = [...perCity.entries()]
    .filter(([k]) => geo.has(k))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 22)
    .map(([k, n]) => ({ city: m.cities.get(k) ?? k, n, ...geo.get(k)! }));
  const measured = m.shows.filter((s) => s.past && s.fill !== null).length;
  return {
    generatedAt: m.meta.generated_at,
    loadedAt: m.loadedAt,
    source: m.source,
    today: m.today,
    shows: m.shows.length,
    upcoming90,
    byKind90: { concert: byKind.concert ?? 0, theater: byKind.theater ?? 0, standup: byKind.standup ?? 0 },
    measured,
    platforms: m.platforms,
    venues: m.venues.size,
    liveCities,
    liveTotal: [...perCity.values()].reduce((a, b) => a + b, 0),
    buckets: m.buckets,
    claude: Boolean(config.anthropicKey),
  };
}

/** A free-text question: rules first, Claude fills the gaps, then the plan and its text. */
export async function ask(q: string) {
  const m = getMarket();
  let parsed = parseRequest(m, q, m.today);
  let note: string | undefined;
  const ai = await claudeReadRequest(q, m.today, Object.keys(m.buckets));
  if (ai) parsed = completeWith(m, parsed, ai);
  else if (claudeEnabled() && !parsed.input) note = 'Claude nu a răspuns la citirea cererii';
  if (!parsed.input) {
    const text =
      (parsed.understood.length ? `Am înțeles: ${parsed.understood.join('; ')}. ` : '') +
      `Lipsește: ${parsed.missing.join(', ')}. Exemplu: „Direcția 5, septembrie, turneu de 4 orașe” sau „stand-up în Cluj și Iași, aprilie 2027”.`;
    return { understood: parsed.understood, missing: parsed.missing, result: null, text, textBy: 'reguli' as const, note };
  }
  const result = planShow(m, parsed.input);
  const answer = await polish(answerText(result));
  return { understood: parsed.understood, missing: [], result, text: answer.text, textBy: answer.by, note: answer.note ?? note };
}
