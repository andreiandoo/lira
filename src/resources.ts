import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Everything LiRa uses, with its licence and what that licence asks of us. Written by hand; npm list read from the lockfile. */
export interface Resource { name: string; what: string; where: string; license: string; url?: string; duty?: string; risk?: string }
export interface ResourceGroup { key: string; title: string; note?: string; items: Resource[] }
export interface NpmPackage { name: string; version: string; license: string; dev: boolean; direct: boolean }

const GROUPS: ResourceGroup[] = [
  {
    key: 'date',
    title: 'Date',
    note: 'Cifrele din aplicație. Nicio dată nu stă în depozitul de cod.',
    items: [
      { name: 'Exportul pieței tics.ro', what: 'Spectacole, săli, artiști, bilete și vânzările măsurate.', where: 'server, la fiecare câteva minute', license: 'acord cu tics.ro', duty: 'Cheia stă doar în .env; datele nu se publică brute.' },
      { name: 'Modelul de vânzări tics.ro', what: 'Estimarea ocupării pentru fiecare oprire din turneu și raportul de precizie.', where: 'server, la cerere', license: 'acord cu tics.ro', duty: 'Dacă nu răspunde, LiRa folosește formula proprie și o spune.' },
      { name: 'Detaliile live ale artistului (tics.ro)', what: 'Urmăritori, curba vânzărilor, prețul în timp, vânzările private.', where: 'server, pe pagina artistului', license: 'acord cu tics.ro', duty: 'Vânzările private se arată doar celui care deține artistul (cerere aprobată).' },
      { name: 'OpenStreetMap', what: 'Fundalul hărților.', where: 'browser', license: 'ODbL 1.0', url: 'https://www.openstreetmap.org/copyright', duty: 'Atribuirea „© OpenStreetMap contributors” cu link, pe fiecare hartă.', risk: 'Serverele de hărți OSM au o politică de utilizare corectă; la trafic mare trebuie un furnizor propriu.' },
    ],
  },
  {
    key: 'servicii',
    title: 'Servicii externe la rulare',
    items: [
      { name: 'Claude (Anthropic)', what: 'Înțelege întrebarea și scrie răspunsul pe cifrele calculate.', where: 'server', license: 'termenii comerciali Anthropic', url: 'https://www.anthropic.com/legal/commercial-terms', duty: 'Plafon zilnic de cereri (CLAUDE_DAILY_CAP); fără date personale în cereri.' },
      { name: 'OSRM', what: 'Distanțele și duratele pe șosea între orașe.', where: 'server', license: 'BSD-2-Clause (programul); datele OSM sub ODbL', url: 'https://project-osrm.org', risk: 'Serverul public de test nu e pentru producție; la nevoie, o instanță proprie. Fără el, distanța în linie dreaptă × 1,35.' },
    ],
  },
  {
    key: 'front',
    title: 'În browser',
    items: [
      { name: 'Leaflet', what: 'Hărțile interactive.', where: 'public/vendor/leaflet', license: 'BSD-2-Clause', url: 'https://github.com/Leaflet/Leaflet/blob/main/LICENSE', duty: 'Fișierul LICENSE păstrat lângă bibliotecă.' },
      { name: 'Plus Jakarta Sans', what: 'Fontul textului și al titlurilor.', where: 'public/fonts', license: 'OFL 1.1', url: 'https://openfontlicense.org', duty: 'Licența OFL păstrată lângă fișierele fontului.' },
      { name: 'JetBrains Mono', what: 'Fontul pentru cifre și etichete.', where: 'public/fonts', license: 'OFL 1.1', url: 'https://openfontlicense.org', duty: 'Licența OFL păstrată lângă fișierele fontului.' },
    ],
  },
  {
    key: 'server',
    title: 'Pe server',
    items: [
      { name: 'Node.js', what: 'Rulează serverul (node:http, fără framework).', where: 'server', license: 'MIT', url: 'https://github.com/nodejs/node/blob/main/LICENSE' },
      { name: 'Anthropic SDK pentru TypeScript', what: 'Clientul pentru Claude.', where: 'node_modules', license: 'MIT' },
      { name: 'tsx', what: 'Rulează direct TypeScript.', where: 'node_modules', license: 'MIT' },
    ],
  },
  {
    key: 'unelte',
    title: 'Unelte de dezvoltare',
    items: [
      { name: 'TypeScript', what: 'Verificarea tipurilor.', where: 'dezvoltare', license: 'Apache-2.0' },
      { name: 'node:test', what: 'Testele.', where: 'dezvoltare', license: 'MIT (parte din Node.js)' },
    ],
  },
  {
    key: 'propriu',
    title: 'Cod propriu',
    note: 'Scris la HackStage 2026, public pe GitHub.',
    items: [
      { name: 'LiRa', what: 'Planificatorul, turneul, oportunitățile, alertele, conturile.', where: 'github.com/andreiandoo/lira', license: 'fără licență declarată', url: 'https://github.com/andreiandoo/lira', risk: 'Fără licență, alții pot citi codul, dar nu au voie să-l refolosească.' },
    ],
  },
];

const PERMISSIVE = new Set(['MIT', 'Apache-2.0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Unlicense']);
let npmCache: NpmPackage[] | null = null;

function npmList(): NpmPackage[] {
  if (npmCache) return npmCache;
  const root = process.cwd();
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  const direct = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]);
  const lockFile = join(root, 'package-lock.json');
  const lock = existsSync(lockFile) ? (JSON.parse(readFileSync(lockFile, 'utf8')) as { packages?: Record<string, { version?: string; license?: string; dev?: boolean }> }) : { packages: {} };
  const out: NpmPackage[] = [];
  for (const [path, p] of Object.entries(lock.packages ?? {})) {
    if (!path.startsWith('node_modules/')) continue;
    const name = path.slice(path.lastIndexOf('node_modules/') + 13);
    let license = p.license ?? '';
    if (!license) {
      try { license = (JSON.parse(readFileSync(join(root, path, 'package.json'), 'utf8')) as { license?: string }).license ?? ''; } catch { /* not installed here */ }
    }
    if (!license && (name.startsWith('@esbuild/') || name === 'fsevents')) license = 'MIT';
    out.push({ name, version: p.version ?? '', license: license || 'necunoscută', dev: !!p.dev, direct: direct.has(name) });
  }
  out.sort((a, b) => Number(b.direct) - Number(a.direct) || Number(a.dev) - Number(b.dev) || a.name.localeCompare(b.name));
  npmCache = out;
  return out;
}

export function resources() {
  const npm = npmList();
  const by = new Map<string, number>();
  for (const p of npm) by.set(p.license, (by.get(p.license) ?? 0) + 1);
  const all = npm.every((p) => PERMISSIVE.has(p.license));
  return {
    groups: GROUPS,
    npm,
    npmByLicense: [...by].map(([license, n]) => ({ license, n })).sort((a, b) => b.n - a.n),
    note: all
      ? 'Toate pachetele npm au licențe permisive (MIT, Apache-2.0, ISC, BSD sau asemănătoare): le putem folosi, cu condiția să păstrăm notițele de licență.'
      : 'Unele pachete npm nu au o licență permisivă cunoscută: verifică-le în tabel înainte de o lansare.',
  };
}
