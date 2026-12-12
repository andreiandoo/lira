import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { config } from './config.js';
import { HttpError, json, serveStatic, type Req, type Res } from './http.js';
import { getMarket, initMarket, overview } from './app.js';

const PUBLIC = resolve('public');
const started = new Date().toISOString();

function getMarketOr503() {
  try {
    return getMarket();
  } catch {
    throw new HttpError(503, 'Datele se încarcă. Încearcă din nou în câteva secunde.');
  }
}

async function api(req: Req, res: Res, path: string): Promise<void> {
  const M = req.method || 'GET';
  if (M === 'GET' && path === '/api/health') return json(res, 200, { ok: true, started });
  getMarketOr503();
  if (M === 'GET' && path === '/api/overview') return json(res, 200, overview());
  throw new HttpError(404, 'Nu există.');
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://local');
  const path = url.pathname;
  try {
    if (path === '/health') return json(res, 200, { ok: true });
    if (path.startsWith('/api/')) return await api(req, res, path);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Metodă nepermisă.');
    if (serveStatic(PUBLIC, path, res)) return;
    // App routes (/, /app/...) all load the single page.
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

initMarket().catch((e) => console.error('[date] încărcarea a eșuat:', (e as Error).message));
