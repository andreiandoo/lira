import { createReadStream, existsSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import type { RawRecord } from './types.js';

/** Parses NDJSON (optionally gzipped) from a stream; bad lines are counted and skipped. */
export async function readRecords(input: Readable, gzipped = true): Promise<{ records: RawRecord[]; bad: number }> {
  const src = gzipped ? input.pipe(createGunzip()) : input;
  const rl = createInterface({ input: src, crlfDelay: Infinity });
  const records: RawRecord[] = [];
  let bad = 0;
  for await (const line of rl) {
    if (!line) continue;
    try {
      const o = JSON.parse(line);
      if (o && typeof o.t === 'string') records.push(o as RawRecord);
      else bad++;
    } catch {
      bad++;
    }
  }
  return { records, bad };
}

export async function readFileRecords(file: string): Promise<RawRecord[]> {
  if (!existsSync(file)) throw new Error(`Fișierul de date lipsește: ${file}`);
  const { records } = await readRecords(createReadStream(file), file.endsWith('.gz'));
  return records;
}
