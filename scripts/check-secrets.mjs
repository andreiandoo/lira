#!/usr/bin/env node
// Blocks secrets and data from entering this public repository.
//   node scripts/check-secrets.mjs            -> checks the staged diff (pre-commit hook)
//   node scripts/check-secrets.mjs --all      -> checks every tracked file (CI, before push)
//   git log -p | node scripts/check-secrets.mjs --stdin  -> checks any text, e.g. the whole history
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const mode = process.argv.includes('--all') ? 'all' : process.argv.includes('--stdin') ? 'stdin' : 'staged';

const PATTERNS = [
  [/sk-ant-[A-Za-z0-9_-]{8,}/, 'Anthropic API key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/postgres(?:ql)?:\/\/[^\s:@/]+:[^\s@/]+@/, 'database URL with a password'],
  [/X-Api-Key['"]?\s*[:=,]\s*['"][A-Za-z0-9_-]{12,}['"]/i, 'API key written in code'],
  [/\b(?:ghp|gho|github_pat)_[A-Za-z0-9_]{20,}/, 'GitHub token'],
  [/AKIA[0-9A-Z]{16}/, 'AWS key'],
];
const BAD_FILES = [/(^|\/)\.env(\..+)?$/, /\.ndjson(\.gz)?$/, /\.gz$/, /\.pem$/, /\.key$/, /\.csv$/];
const ALLOWED_FILES = [/(^|\/)\.env\.example$/];

// Values from the local .env (any format) must never appear in a commit.
function envValues() {
  if (!existsSync('.env')) return [];
  return readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*export\s+/, ''))
    .filter((l) => /^[A-Z0-9_]+\s*=/.test(l))
    .map((l) => l.slice(l.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, ''))
    .filter((v) => v.length >= 12 && !/^https?:\/\/[^@]*$/.test(v));
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

let files = [];
let text = '';
if (mode === 'staged') {
  files = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR']).split('\n').filter(Boolean);
  text = git(['diff', '--cached', '-U0', '--diff-filter=ACMR'])
    .split('\n')
    .filter((l) => l.startsWith('+') && !l.startsWith('+++'))
    .join('\n');
} else if (mode === 'all') {
  files = git(['ls-files']).split('\n').filter(Boolean);
  text = files
    .filter((f) => existsSync(f) && !/\.(png|jpe?g|webp|woff2?|ico)$/i.test(f))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n');
} else {
  text = readFileSync(0, 'utf8');
}

const problems = [];
for (const f of files) {
  if (BAD_FILES.some((r) => r.test(f)) && !ALLOWED_FILES.some((r) => r.test(f))) problems.push(`file not allowed in the repo: ${f}`);
}
for (const [re, what] of PATTERNS) if (re.test(text)) problems.push(`looks like a ${what}`);
for (const v of envValues()) if (text.includes(v)) problems.push('contains a value from your local .env');

if (problems.length) {
  console.error('\nSecret check FAILED:\n  - ' + [...new Set(problems)].join('\n  - ') + '\n');
  process.exit(1);
}
console.log(`Secret check ok (${mode}).`);
