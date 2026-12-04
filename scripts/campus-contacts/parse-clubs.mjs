#!/usr/bin/env node
/**
 * Parses the raw Exa results into one deduped list of clubs.
 *
 * Usage: node scripts/campus-contacts/parse-clubs.mjs
 * Output: scripts/campus-contacts/clubs-raw.csv
 */

import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const rawDir = join(here, 'raw');

if (!existsSync(rawDir)) {
  console.error('No raw/ folder. Run fetch-clubs.sh first.');
  process.exit(1);
}

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const CLUBISH = /adhd|neurodiver|neurodiverse|audhd|society|club|alliance|association|student organization|student group/i;
const NOISE = /(\.png|\.jpg|\.svg|sentry|wixpress|example\.com|domain\.com|sentry\.io)/i;

const rows = new Map();

for (const file of readdirSync(rawDir).filter((f) => f.endsWith('.json'))) {
  const data = JSON.parse(readFileSync(join(rawDir, file), 'utf8'));
  for (const r of data.results || []) {
    const title = (r.title || '').trim();
    const url = (r.url || '').trim();
    const text = (r.text || '').replace(/\s+/g, ' ');
    if (!url) continue;
    if (!CLUBISH.test(`${title} ${url} ${text.slice(0, 400)}`)) continue;

    const emails = [...new Set((text.match(EMAIL) || []).map((e) => e.toLowerCase()))]
      .filter((e) => !NOISE.test(e))
      .slice(0, 3);

    const key = url.replace(/[#?].*$/, '');
    const existing = rows.get(key);
    if (existing) {
      existing.emails = [...new Set([...existing.emails, ...emails])].slice(0, 3);
      continue;
    }

    rows.set(key, { title, url: key, emails, source: file });
  }
}

const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ''));
const list = [...rows.values()];
const csv = ['title,url,emails,source']
  .concat(list.map((r) => [r.title, r.url, r.emails.join(' '), r.source].map(esc).join(',')))
  .join('\n');

writeFileSync(join(here, 'clubs-raw.csv'), csv, 'utf8');

const withEmail = list.filter((r) => r.emails.length).length;
console.log(`Parsed ${list.length} candidate pages, ${withEmail} with at least one email.`);
console.log(`Wrote ${join(here, 'clubs-raw.csv')}`);
