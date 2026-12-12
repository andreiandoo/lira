import { existsSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { apiEnabled, config } from '../config.js';
import { readFileRecords } from './read.js';
import type { RawRecord } from './types.js';

export interface Snapshot {
  records: RawRecord[];
  source: 'api' | 'fișier';
  loadedAt: string;
}

const FILE = () => join(config.dataDir, 'market.ndjson.gz');
let lastModified: string | null = null;

/**
 * Downloads the export when the API is configured. 304 = nothing new. Any failure keeps the
 * last good copy on disk, so the app never starts empty because the network is down.
 * Errors are summarized: URLs and keys never reach the logs or the browser.
 */
async function download(): Promise<'nou' | 'neschimbat' | 'eroare'> {
  try {
    const headers: Record<string, string> = { 'X-Api-Key': config.marketApiKey, Accept: 'application/x-ndjson' };
    if (lastModified && existsSync(FILE())) headers['If-Modified-Since'] = lastModified;
    const r = await fetch(config.marketExportUrl, { headers, signal: AbortSignal.timeout(60_000) });
    if (r.status === 304) return 'neschimbat';
    if (!r.ok) {
      console.warn(`[date] exportul a răspuns ${r.status}; rămân pe copia locală`);
      return 'eroare';
    }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 1000 || buf[0] !== 0x1f || buf[1] !== 0x8b) {
      console.warn('[date] exportul nu e un fișier gzip valid; rămân pe copia locală');
      return 'eroare';
    }
    const tmp = FILE() + '.tmp';
    writeFileSync(tmp, buf);
    renameSync(tmp, FILE());
    lastModified = r.headers.get('last-modified');
    return 'nou';
  } catch (e) {
    console.warn(`[date] exportul nu a putut fi descărcat (${(e as Error).name}); rămân pe copia locală`);
    return 'eroare';
  }
}

export async function loadSnapshot(): Promise<Snapshot & { changed: boolean }> {
  let source: Snapshot['source'] = 'fișier';
  let changed = true;
  if (apiEnabled()) {
    const d = await download();
    if (d !== 'eroare') source = 'api';
    if (d === 'neschimbat') changed = false;
  }
  const records = await readFileRecords(FILE());
  return { records, source, loadedAt: new Date().toISOString(), changed };
}

export function dataFileAge(): string | null {
  return existsSync(FILE()) ? statSync(FILE()).mtime.toISOString() : null;
}

/** Calls `onData` now and then every REFRESH_MINUTES with a new snapshot (only when it changed). */
export async function startRefresh(onData: (s: Snapshot) => void): Promise<void> {
  const first = await loadSnapshot();
  onData(first);
  if (!apiEnabled()) return;
  setInterval(async () => {
    try {
      const s = await loadSnapshot();
      if (s.changed) onData(s);
    } catch (e) {
      console.warn('[date] reîmprospătarea a eșuat:', (e as Error).message);
    }
  }, config.refreshMinutes * 60_000).unref();
}
