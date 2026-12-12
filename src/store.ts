import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './config.js';
import { HttpError } from './http.js';

/**
 * Small tables kept as JSON files in DATA_DIR/app (never in the repo).
 * Every operation reads the whole file and writes it back atomically (tmp file, then rename).
 */
const DIR = () => join(config.dataDir, 'app');
const BACKUPS = () => join(DIR(), 'backups');
const KEEP_DAYS = 30;

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

let backedUpOn = '';
/** Before the first write of a UTC day, copy every table to backups/YYYY-MM-DD; drop folders older than 30 days. */
function dailyBackup(): void {
  const today = new Date().toISOString().slice(0, 10);
  if (backedUpOn === today) return;
  backedUpOn = today;
  const dir = join(BACKUPS(), today);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(DIR())) if (f.endsWith('.json')) copyFileSync(join(DIR(), f), join(dir, f));
  }
  const cut = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
  for (const d of readdirSync(BACKUPS())) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < cut) rmSync(join(BACKUPS(), d), { recursive: true, force: true });
}

function readTable<T>(name: string): T[] {
  const file = join(DIR(), name + '.json');
  if (!existsSync(file)) return [];
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    if (!Array.isArray(data)) throw new Error('nu e o listă');
    return data as T[];
  } catch (e) {
    // An unreadable file is never treated as empty: restore the newest valid backup.
    const days = existsSync(BACKUPS()) ? readdirSync(BACKUPS()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse() : [];
    for (const d of days) {
      const b = join(BACKUPS(), d, name + '.json');
      if (!existsSync(b)) continue;
      try {
        const data = JSON.parse(readFileSync(b, 'utf8'));
        if (!Array.isArray(data)) continue;
        copyFileSync(file, `${file}.corrupt-${Date.now()}`);
        writeFileSync(file, readFileSync(b));
        console.error(`app/${name}.json nu se poate citi; restaurat din backup-ul ${d}.`);
        return data as T[];
      } catch { /* try an older one */ }
    }
    throw new Error(`app/${name}.json nu se poate citi și nu există backup valid: ${(e as Error).message}`);
  }
}

function writeTable<T>(name: string, rows: T[]): void {
  mkdirSync(DIR(), { recursive: true });
  mkdirSync(BACKUPS(), { recursive: true });
  dailyBackup();
  const file = join(DIR(), name + '.json');
  const tmp = file + '.tmp';
  writeFileSync(tmp, JSON.stringify(rows, null, 1), { mode: 0o600 });
  renameSync(tmp, file);
}

export interface Table<T extends { id: string }> {
  all(): T[];
  find(pred: (r: T) => boolean): T | undefined;
  filter(pred: (r: T) => boolean): T[];
  insert(row: T): T;
  insertMany(rows: T[]): number;
  update(id: string, patch: Partial<T>): T | undefined;
  updateWhere(pred: (r: T) => boolean, patch: (r: T) => Partial<T>): number;
  remove(pred: (r: T) => boolean): number;
}

/** A table of at most `cap` rows. When full, 'drop' lets the oldest go (logs, history); 'refuse' fails the insert (accounts). */
export function table<T extends { id: string }>(name: string, cap: number, whenFull: 'drop' | 'refuse' = 'drop'): Table<T> {
  return {
    all: () => readTable<T>(name),
    find: (pred) => readTable<T>(name).find(pred),
    filter: (pred) => readTable<T>(name).filter(pred),
    insert(row) {
      const rows = readTable<T>(name);
      if (whenFull === 'refuse' && rows.length >= cap) throw new HttpError(507, 'Tabelul e plin.');
      rows.push(row);
      writeTable(name, rows.slice(-cap));
      return row;
    },
    insertMany(add) {
      const rows = readTable<T>(name);
      if (whenFull === 'refuse' && rows.length + add.length > cap) throw new HttpError(507, 'Tabelul e plin.');
      if (add.length) writeTable(name, [...rows, ...add].slice(-cap));
      return add.length;
    },
    update(id, patch) {
      const rows = readTable<T>(name);
      const r = rows.find((x) => x.id === id);
      if (!r) return undefined;
      Object.assign(r, patch, { id });
      writeTable(name, rows);
      return r;
    },
    updateWhere(pred, patch) {
      const rows = readTable<T>(name);
      let n = 0;
      for (const r of rows) if (pred(r)) { Object.assign(r, patch(r), { id: r.id }); n++; }
      if (n) writeTable(name, rows);
      return n;
    },
    remove(pred) {
      const rows = readTable<T>(name);
      const keep = rows.filter((r) => !pred(r));
      if (keep.length !== rows.length) writeTable(name, keep);
      return rows.length - keep.length;
    },
  };
}

/** For tests: where the tables live. */
export const storeDir = DIR;
export const storeExists = () => existsSync(DIR()) && statSync(DIR()).isDirectory();
