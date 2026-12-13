import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { config } from './config.js';
import { clientIp, html, HttpError, json, readJson, serveStatic, type Req, type Res } from './http.js';
import { planShow, type PlanInput } from './engine/plan.js';
import { findPerformers } from './engine/performers.js';
import { afterMarketLoad, ask, getMarket, initMarket, overview } from './app.js';
import { allow } from './limits.js';
import { planTour } from './engine/tour.js';
import { cleanTourInput } from './tourInput.js';
import { forecastReport } from './data/report.js';
import { precision } from './engine/precision.js';
import { venueOptions } from './engine/venues.js';
import { anchorOf, comparablesFor } from './engine/plan.js';
import { getPerformer, summarize } from './engine/performers.js';
import { cityGeo } from './engine/geo.js';
import { norm } from './engine/text.js';
import { homeData, renderHome } from './home.js';
import { accountApi, recordAsk } from './accountApi.js';
import { marketAccountApi, scanAllAlerts } from './marketApi.js';
import { adminApi, applyVenueOverrides } from './adminApi.js';
import { toursApi } from './toursApi.js';

const PUBLIC = resolve('public');
const started = new Date().toISOString();

function getMarketOr503() {
  try {
    return getMarket();
  } catch {
    throw new HttpError(503, 'Datele se încarcă. Încearcă din nou în câteva secunde.');
  }
}

/** Only known fields, bounded lengths: the input comes from the browser. */
function cleanInput(b: Record<string, unknown>): PlanInput {
  const str = (v: unknown, max = 80) => (typeof v === 'string' ? v.slice(0, max) : undefined);
  const month = str(b.month, 7);
  if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new HttpError(400, 'Alege luna (AAAA-LL).');
  const kind = str(b.kind);
  return {
    month,
    performer: str(b.performer),
    kind: kind === 'concert' || kind === 'standup' || kind === 'theater' ? kind : undefined,
    genre: str(b.genre, 30),
    region: str(b.region, 20),
    nCities: typeof b.nCities === 'number' ? Math.max(1, Math.min(12, Math.round(b.nCities))) : undefined,
    cities: Array.isArray(b.cities) ? b.cities.slice(0, 12).map((c) => str(c)).filter((c): c is string => !!c) : undefined,
  };
}

async function api(req: Req, res: Res, path: string, url: URL): Promise<void> {
  const M = req.method || 'GET';
  if (M === 'GET' && path === '/api/health') return json(res, 200, { ok: true, started });
  // A cross-site form cannot send JSON without a preflight: every POST must declare JSON.
  if (M === 'POST' && !String(req.headers['content-type'] ?? '').includes('application/json')) throw new HttpError(415, 'Trimite JSON.');
  if (await accountApi(req, res, path)) return;
  if (await toursApi(req, res, path)) return;
  const market = getMarketOr503();
  if (await marketAccountApi(req, res, path, url, market)) return;
  if (await adminApi(req, res, path, market)) return;
  if (M === 'GET' && path === '/api/overview') return json(res, 200, overview());
  if (M === 'GET' && path === '/api/performers') return json(res, 200, findPerformers(getMarket(), String(url.searchParams.get('q') ?? '').slice(0, 80)));
  if (M === 'POST' && path === '/api/ask') {
    if (!allow('ask:' + clientIp(req), config.askPerIpPerHour)) throw new HttpError(429, 'Prea multe întrebări într-o oră. Încearcă puțin mai târziu.');
    const b = await readJson<{ q?: unknown; record?: unknown }>(req);
    const q = String(b.q ?? '').trim().slice(0, 500);
    if (q.length < 3) throw new HttpError(400, 'Scrie ce vrei să planifici.');
    const r = await ask(q);
    if (b.record !== false) recordAsk(req, q, r);
    return json(res, 200, r);
  }
  if (M === 'POST' && path === '/api/plan') return json(res, 200, planShow(getMarket(), cleanInput(await readJson(req))));
  if (M === 'GET' && path === '/api/tour/cities') {
    const m = getMarket();
    const geo = cityGeo(m);
    return json(res, 200, [...m.cities.entries()].filter(([k]) => geo.has(k)).map(([, name]) => name).sort((a, b) => a.localeCompare(b, 'ro')));
  }
  if (M === 'GET' && path === '/api/tour/venues') {
    const m = getMarket();
    const q = url.searchParams;
    const performer = String(q.get('performer') ?? '').slice(0, 80) || undefined;
    const kindQ = q.get('kind');
    const kind = kindQ === 'standup' || kindQ === 'theater' || kindQ === 'concert' ? kindQ : undefined;
    const p = performer ? getPerformer(m, performer) : null;
    const anchor = anchorOf(m, { performer, kind, genre: String(q.get('genre') ?? '').slice(0, 30) || undefined, month: m.today.slice(0, 7) }, p);
    const comps = comparablesFor(m, anchor, new Set((p?.shows ?? []).map((s) => s.id)), '9999-12-31', []).shows;
    const typical = p ? summarize(m, p).typicalCapacity : null;
    return json(res, 200, venueOptions(m, anchor.kind, comps, norm(String(q.get('city') ?? '').slice(0, 80)), typical).slice(0, 30));
  }
  if (M === 'GET' && path === '/api/precision') return json(res, 200, precision(await forecastReport(), getMarket().buckets));
  if (M === 'POST' && path === '/api/tour') {
    if (!allow('tour:' + clientIp(req), 300)) throw new HttpError(429, 'Prea multe calcule într-o oră. Încearcă puțin mai târziu.');
    return json(res, 200, await planTour(getMarket(), cleanTourInput(await readJson(req))));
  }
  throw new HttpError(404, 'Nu există.');
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://local');
  const path = url.pathname;
  try {
    if (path === '/health') return json(res, 200, { ok: true });
    if (path.startsWith('/api/')) return await api(req, res, path, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Metodă nepermisă.');
    if (path === '/') {
      let data = null;
      try { data = homeData(getMarket()); } catch { /* market not loaded yet: the page keeps its built-in numbers */ }
      return html(res, renderHome(resolve(PUBLIC, 'home.html'), data));
    }
    if ((path === '/demo' || path === '/demo/') && serveStatic(PUBLIC, '/demo.html', res)) return;
    if (serveStatic(PUBLIC, path, res, req.headers.range)) return;
    // App routes (/app, /app/...) all load the single page.
    if (serveStatic(PUBLIC, '/index.html', res)) return;
    throw new HttpError(404, 'Nu există.');
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    // Never leak internals (URLs, keys, stack traces) to the browser.
    json(res, status, { error: e instanceof HttpError ? e.message : 'Eroare internă.' });
  }
});

server.listen(config.port, config.host, () => {
  console.log(`LiRa on http://${config.host}:${config.port}`);
});

afterMarketLoad(applyVenueOverrides);
afterMarketLoad(scanAllAlerts);
initMarket().catch((e) => console.error('[date] încărcarea a eșuat:', (e as Error).message));
