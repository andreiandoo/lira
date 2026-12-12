/**
 * Hall contacts from the server's terminal:
 *   npm run contacts -- import <file.json>   (a list of {id, phone, email, website, facebook, instagram})
 *   npm run contacts -- count
 * Contacts typed by an admin in the app are never overwritten.
 */
import { readFileSync } from 'node:fs';
import { importContacts, venueContacts } from '../src/adminApi.js';

const [cmd, file] = process.argv.slice(2);
try {
  if (cmd === 'import' && file) {
    const data = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''));
    const rows = Array.isArray(data) ? data : data.rows ?? data.data;
    if (!Array.isArray(rows)) throw new Error('Fișierul nu conține o listă de săli.');
    const r = importContacts(rows, 'terminal');
    console.log(`Importate: ${r.imported}. Fără date: ${r.empty}. Id-uri invalide: ${r.unknown}. Scrise de mână și păstrate: ${r.keptManual}. Total contacte: ${r.total}.`);
  } else if (cmd === 'count') {
    console.log(`Contacte de săli: ${venueContacts.all().length}`);
  } else {
    console.log('Folosire: npm run contacts -- import <fișier.json> | count');
    process.exitCode = 1;
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
