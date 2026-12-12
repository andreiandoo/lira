import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Reads .env (KEY=value lines) into process.env without overriding real environment variables. */
function loadDotEnv(file = '.env'): void {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
loadDotEnv();

const env = process.env;
const int = (v: string | undefined, d: number) => (v && /^\d+$/.test(v) ? Number(v) : d);

export const config = {
  port: int(env.PORT, 3078),
  host: env.HOST || '127.0.0.1',
  publicUrl: (env.PUBLIC_URL || 'http://localhost:3078').replace(/\/$/, ''),

  /** Folder with market.ndjson.gz, local-show-tax.json, forecast-report.json. Never inside the repo. */
  dataDir: resolve(env.DATA_DIR || '../lira-data'),

  /** Market data API (all URLs come from the environment; the key is sent as X-Api-Key). */
  marketApiKey: env.MARKET_API_KEY || '',
  marketExportUrl: env.MARKET_EXPORT_URL || '',
  forecastUrl: env.FORECAST_URL || '',
  forecastReportUrl: env.FORECAST_REPORT_URL || '',
  artistLiveUrl: env.ARTIST_LIVE_URL || '',
  refreshMinutes: int(env.REFRESH_MINUTES, 10),

  /** OSRM-compatible router for road distances; empty = straight-line estimate. */
  routingUrl: env.ROUTING_URL || '',

  /** Claude: off when the key is empty; the app works with rules alone. */
  anthropicKey: env.ANTHROPIC_API_KEY || '',
  claudeModel: env.CLAUDE_MODEL || 'claude-haiku-5-5',
  claudeDailyCap: int(env.CLAUDE_DAILY_CAP, 300),
  askPerIpPerHour: int(env.ASK_PER_IP_PER_HOUR, 30),
};

export const apiEnabled = () => Boolean(config.marketApiKey && config.marketExportUrl);
