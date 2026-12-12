import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { config } from '../config.js';

/** One past concert, estimated only from what was known before it, then compared with what sold. */
export interface ReportCase {
  id: number;
  title: string | null;
  url: string | null;
  day: string;
  city: string | null;
  venue: string | null;
  genre: string | null;
  capacity: number | null;
  /** how the real fill was measured: seat map or ticket stock */
  method: string | null;
  actual: number;
  estimate: number;
  /** the simple fallback formula */
  old: number;
  /** what was known beforehand: "sala|artist", "sala-noua|artist-nou", ... */
  group: string;
}

export interface MethodError {
  all: number;
  last20: number;
  bias: number;
  in15: number;
}

export interface ForecastReport {
  version: string | null;
  presale: {
    tested: { from: string; to: string; n: number } | null;
    mae: Record<string, MethodError>;
    labels: Record<string, string>;
    shown: string;
    by_source: Record<string, { n: number; lira: number; model: number }>;
    interval: { coverage: number; width: number } | null;
    typical_error: Record<string, number>;
    cases: ReportCase[];
  };
  prices: { kinds?: Record<string, { lira: { n: number; err: number; in: number }; ours: { n: number; err: number; in: number } }> } | null;
  nowcast: { days: number; mae: number | null; stays: number | null; pace: number | null; test: number | null }[];
}

const FILE = () => join(config.dataDir, 'forecast-report.json');
let memo: { at: number; report: ForecastReport | null } | null = null;

function valid(r: unknown): r is ForecastReport {
  const p = (r as ForecastReport | null)?.presale;
  return !!p && typeof p === 'object' && typeof p.mae === 'object' && Array.isArray(p.cases);
}

function fromFile(): ForecastReport | null {
  try {
    if (!existsSync(FILE())) return null;
    const r = JSON.parse(readFileSync(FILE(), 'utf8'));
    return valid(r) ? r : null;
  } catch {
    return null;
  }
}

/**
 * The estimate's test on past concerts, from the data API (memo 1 h). If the API is off or fails,
 * the last good copy in DATA_DIR. Null when there is neither.
 */
export async function forecastReport(): Promise<ForecastReport | null> {
  if (memo && Date.now() - memo.at < 3_600_000) return memo.report;
  let report: ForecastReport | null = null;
  if (config.forecastReportUrl && config.marketApiKey) {
    try {
      const res = await fetch(config.forecastReportUrl, {
        headers: { Accept: 'application/json', 'X-Api-Key': config.marketApiKey },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const body = await res.json();
        if (valid(body)) {
          report = body;
          const tmp = FILE() + '.tmp';
          writeFileSync(tmp, JSON.stringify(body));
          renameSync(tmp, FILE());
        }
      } else console.warn(`forecast report: HTTP ${res.status}`);
    } catch (e) {
      console.warn('forecast report: ' + (e instanceof Error ? e.name : 'error'));
    }
  }
  report ??= fromFile();
  memo = { at: Date.now(), report };
  return report;
}
