import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';
import { REGIONS } from '../engine/regions.js';

/**
 * Claude is optional. It does two things only: reads a free-text question into fields, and
 * rewrites the answer text. Every number comes from the engine; rewrites with new numbers are
 * thrown away (see answer.ts). Off when ANTHROPIC_API_KEY is empty.
 */

export const claudeEnabled = () => Boolean(config.anthropicKey);

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: config.anthropicKey, timeout: 30_000, maxRetries: 1 }));

// Daily cap, counted per process and reset when the UTC day changes.
let capDay = '';
let used = 0;
export function takeCall(): boolean {
  const d = new Date().toISOString().slice(0, 10);
  if (d !== capDay) {
    capDay = d;
    used = 0;
  }
  if (used >= config.claudeDailyCap) return false;
  used++;
  return true;
}
export const callsToday = () => used;

// Answers repeat during a demo: remember them for 24 h (max 500).
const memo = new Map<string, { at: number; value: unknown }>();
export function remember<T>(key: string, value?: T): T | undefined {
  if (value !== undefined) {
    if (memo.size >= 500) memo.delete(memo.keys().next().value!);
    memo.set(key, { at: Date.now(), value });
    return value;
  }
  const hit = memo.get(key);
  if (!hit || Date.now() - hit.at > 86_400_000) return undefined;
  return hit.value as T;
}
const memoKey = (prefix: string, s: string) => `${prefix}|${config.claudeModel}|${s.trim().toLowerCase().replace(/\s+/g, ' ')}`;

export interface ClaudeFields {
  performer: string | null;
  kind: 'concert' | 'standup' | 'theater' | null;
  genre: string | null;
  month: string | null;
  cities: string[];
  n_cities: number | null;
  region: string | null;
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['performer', 'kind', 'genre', 'month', 'cities', 'n_cities', 'region'],
  properties: {
    performer: { type: ['string', 'null'] },
    kind: { type: ['string', 'null'], enum: ['concert', 'standup', 'theater', null] },
    genre: { type: ['string', 'null'] },
    month: { type: ['string', 'null'] },
    cities: { type: 'array', items: { type: 'string' } },
    n_cities: { type: ['integer', 'null'] },
    region: { type: ['string', 'null'] },
  },
} as const;

function systemPrompt(today: string, genres: string[]): string {
  return [
    'Extragi dintr-o cerere scrisă în română câmpurile pentru planificarea unui spectacol sau a unui turneu în România.',
    `Data de azi: ${today}.`,
    'performer: numele artistului, al trupei sau al trupei de teatru exact cum e scris în cerere, altfel null.',
    'kind: concert, standup (stand-up, comedie) sau theater (teatru), doar dacă cererea o spune sau reiese clar din ea, altfel null.',
    `genre: unul dintre ${genres.join(', ')}, doar pentru concerte și doar dacă cererea spune genul, altfel null.`,
    'month: luna cerută ca YYYY-MM; o lună fără an care a trecut deja anul acesta înseamnă anul viitor. Pentru un anotimp sau o perioadă („primăvara viitoare”, „la vară”, „după Paște”) alegi prima lună a perioadei. null doar dacă cererea nu spune nimic despre timp.',
    'cities: orașele din România cerute explicit, cu diacritice (ex. „Cluj-Napoca”, „Iași”); [] dacă nu sunt. O regiune nu e o listă de orașe: lași [] și nu ghicești orașe.',
    `region: una dintre ${REGIONS.map((r) => r.key).join(', ')} dacă cererea numește o regiune istorică (Transilvania = ardeal, „la mare” sau litoral = dobrogea), altfel null.`,
    'n_cities: câte orașe sau spectacole vrea în turneu, altfel null.',
    'Nu inventezi nimic din ce nu e în cerere.',
  ].join(' ');
}

function validate(raw: unknown, genres: string[]): ClaudeFields | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : null);
  const kind = o.kind === 'concert' || o.kind === 'standup' || o.kind === 'theater' ? o.kind : null;
  const month = s(o.month);
  const n = typeof o.n_cities === 'number' && Number.isInteger(o.n_cities) && o.n_cities >= 1 && o.n_cities <= 12 ? o.n_cities : null;
  return {
    performer: s(o.performer),
    kind,
    genre: s(o.genre) && genres.includes(String(o.genre)) ? String(o.genre) : null,
    month: month && /^20\d\d-(0[1-9]|1[0-2])$/.test(month) ? month : null,
    cities: Array.isArray(o.cities) ? o.cities.map(s).filter((c): c is string => !!c).slice(0, 12) : [],
    n_cities: n,
    region: s(o.region) && REGIONS.some((r) => r.key === o.region) ? String(o.region) : null,
  };
}

export async function claudeReadRequest(q: string, today: string, genres: string[]): Promise<ClaudeFields | null> {
  if (!claudeEnabled()) return null;
  const key = memoKey('r', today + '|' + q);
  const hit = remember<ClaudeFields>(key);
  if (hit) return hit;
  if (!takeCall()) return null;
  try {
    const r = await getClient().messages.create({
      model: config.claudeModel,
      max_tokens: 2000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> } },
      system: systemPrompt(today, genres),
      messages: [{ role: 'user', content: q.slice(0, 500) }],
    });
    if (r.stop_reason === 'refusal') return null;
    const text = r.content.find((b): b is Anthropic.TextBlock => b.type === 'text')?.text ?? '';
    const v = validate(JSON.parse(text), genres);
    return v ? remember(key, v)! : null;
  } catch (e) {
    console.warn('[claude] citirea cererii a eșuat:', e instanceof Anthropic.APIError ? `${e.status}` : (e as Error).name);
    return null;
  }
}

/** Rewrites a template in natural Romanian. The caller checks that no number was added. */
export async function claudeRewrite(template: string): Promise<{ text: string } | { error: string } | null> {
  if (!claudeEnabled()) return null;
  const key = memoKey('p', template);
  const hit = remember<string>(key);
  if (hit) return { text: hit };
  if (!takeCall()) return { error: 'plafonul zilnic pentru Claude a fost atins' };
  try {
    const r = await getClient().messages.create({
      model: config.claudeModel,
      max_tokens: 4000,
      output_config: { effort: 'low' },
      system:
        'Rescrii în română naturală, pentru un artist, un agent de booking sau un organizator, un rezumat de date de piață. Păstrezi TOATE cifrele exact cum sunt și nu adaugi nicio cifră, dată, preț sau nume nou. Păstrezi titlurile de secțiune îngroșate (**...**) și secțiunea „Limitele datelor”. Fără introducere și fără încheiere; propoziții scurte și clare.',
      messages: [{ role: 'user', content: template }],
    });
    if (r.stop_reason === 'refusal') return { error: 'Claude a refuzat rescrierea' };
    const text = r.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('').trim();
    return text ? { text } : { error: 'răspuns gol' };
  } catch (e) {
    console.warn('[claude] rescrierea a eșuat:', e instanceof Anthropic.APIError ? `${e.status}` : (e as Error).name);
    return { error: 'Claude indisponibil' };
  }
}

export function rememberRewrite(template: string, text: string): void {
  remember(memoKey('p', template), text);
}
