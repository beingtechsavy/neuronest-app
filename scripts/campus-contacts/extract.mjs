#!/usr/bin/env node
/**
 * Builds a campus contact list.
 *
 * CEDAR tells you each institution's disability office and links to its website;
 * the office's own site is where the real email address lives. This walks that
 * one hop and extracts it.
 *
 * Usage:
 *   node scripts/campus-contacts/extract.mjs --input institutions.csv --out campus-contacts.csv --limit 200
 *
 * Input CSV needs at least:   name,website
 * Output adds:                office,email,phone,source_url,status
 *
 * Zero dependencies. Node 18+.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const args = process.argv.slice(2);
const arg = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const INPUT = arg('--input', 'institutions.csv');
const OUTPUT = arg('--out', 'campus-contacts.csv');
const LIMIT = Number(arg('--limit', '200'));
const DELAY_MS = Number(arg('--delay', '800'));

const DISABILITY_LINK = /disabilit|accessib|learning.?support|student.?success|accommodat|adhd|dss|drc|ods|ada/i;
const DISABILITY_MAILBOX = /disab|access|dss|drc|ods|ada|accommodat|learning|success/i;
const GENERIC = /^(webmaster|privacy|postmaster|abuse|news|media|jobs|hr|ithelp|helpdesk|support|info|admin|contact)@/i;
const ASSET = /\.(png|jpe?g|gif|svg|webp|pdf|zip)$/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim()));
}

const esc = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

async function fetchHtml(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'user-agent': 'Neuronest researcher (contact arpan@neuronest.work)',
        accept: 'text/html',
      },
    });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') || '';
    if (!type.includes('html')) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractEmails(html) {
  const found = new Set();
  const re = /mailto:([^"'?>#\s]+)/gi;
  let m;
  while ((m = re.exec(html))) {
    let email = m[1].trim();
    try { email = decodeURIComponent(email); } catch { /* keep raw */ }
    email = email.toLowerCase().replace(/^mailto:/, '');
    if (!email.includes('@') || ASSET.test(email) || GENERIC.test(email)) continue;
    found.add(email);
  }
  return [...found];
}

function extractPhones(html) {
  const found = new Set();
  const re = /tel:([+0-9().\-\s]{7,})/gi;
  let m;
  while ((m = re.exec(html))) found.add(m[1].trim());
  return [...found];
}

function findOfficeLinks(html, base) {
  const links = [];
  const re = /<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    let href = m[1].trim();
    if (!href || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
    let url;
    try { url = new URL(href, base).toString(); } catch { continue; }
    if (!url.startsWith('http')) continue;
    const text = m[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (DISABILITY_LINK.test(text) || DISABILITY_LINK.test(url)) links.push({ url, text });
  }
  return links;
}

async function resolveRow(row) {
  const homepage = row.website;
  if (!homepage || !/^https?:/i.test(homepage)) {
    return { ...row, status: 'no-website' };
  }

  const visited = [];
  let allEmails = [];
  let allPhones = [];

  const home = await fetchHtml(homepage);
  if (!home) return { ...row, status: 'site-unreachable' };
  visited.push(homepage);
  allEmails = allEmails.concat(extractEmails(home));
  allPhones = allPhones.concat(extractPhones(home));

  if (!allEmails.length) {
    const candidates = findOfficeLinks(home, homepage).slice(0, 3);
    for (const link of candidates) {
      await sleep(DELAY_MS);
      const page = await fetchHtml(link.url);
      if (!page) continue;
      visited.push(link.url);
      allEmails = allEmails.concat(extractEmails(page));
      allPhones = allPhones.concat(extractPhones(page));
      if (allEmails.some((e) => DISABILITY_MAILBOX.test(e))) break;
    }
  }

  const uniqueEmails = [...new Set(allEmails)];
  const best = uniqueEmails.find((e) => DISABILITY_MAILBOX.test(e)) || uniqueEmails[0] || '';
  const officeFromLink = findOfficeLinks(home, homepage)[0]?.text || '';

  return {
    ...row,
    office: row.office || officeFromLink,
    email: best,
    phone: row.phone || allPhones[0] || '',
    source_url: best ? visited[visited.length - 1] : '',
    status: best ? 'found' : 'no-email',
  };
}

async function main() {
  if (!existsSync(INPUT)) {
    console.error(`Missing ${INPUT}. Create it with columns: name,website`);
    process.exit(1);
  }

  const rows = parseCsv(readFileSync(INPUT, 'utf8'));
  const header = rows.shift().map((h) => h.trim().toLowerCase());
  const index = (name) => header.indexOf(name);

  const records = rows.slice(0, LIMIT).map((cells) => ({
    name: cells[index('name')] || '',
    office: cells[index('office')] || '',
    website: cells[index('website')] || '',
    city: cells[index('city')] || '',
    state: cells[index('state')] || '',
    phone: cells[index('phone')] || '',
  }));

  const results = [];
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    process.stdout.write(`[${i + 1}/${records.length}] ${r.name || r.website} ... `);
    const resolved = await resolveRow(r);
    console.log(resolved.status, resolved.email || '');
    results.push(resolved);
    await sleep(DELAY_MS);
  }

  const cols = ['name', 'office', 'email', 'phone', 'website', 'city', 'state', 'source_url', 'status'];
  const csv = [cols.join(',')]
    .concat(results.map((r) => cols.map((c) => esc(r[c])).join(',')))
    .join('\n');

  writeFileSync(OUTPUT, csv, 'utf8');
  const found = results.filter((r) => r.status === 'found').length;
  console.log(`\nWrote ${OUTPUT}: ${found}/${results.length} with an email.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
