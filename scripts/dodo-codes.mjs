#!/usr/bin/env node
/**
 * Creates one 100%-off campus discount per club, copied from the Binghamton
 * settings, instead of duplicating fifteen fields by hand seventeen times.
 *
 * Dry run by default. It prints what it would create.
 *   node scripts/dodo-codes.mjs            # preview
 *   node scripts/dodo-codes.mjs --apply    # create them
 *
 * Requires DODO_PAYMENTS_API_KEY with the Discounts: Write permission, and
 * DODO_PRODUCT_PRO_MONTHLY in .env.local.
 */

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const envPath = join(here, '..', '.env.local');

if (!existsSync(envPath)) {
  console.error('Missing .env.local');
  process.exit(1);
}

const env = {};
for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (match) env[match[1]] = match[2].trim();
}

const apiKey = env.DODO_PAYMENTS_API_KEY;
const productId = env.DODO_PRODUCT_PRO_MONTHLY;
const testMode = env.DODO_PAYMENTS_ENVIRONMENT === 'test_mode';
const base = testMode ? 'https://test.dodopayments.com' : 'https://live.dodopayments.com';

if (!apiKey) {
  console.error('DODO_PAYMENTS_API_KEY is empty in .env.local');
  process.exit(1);
}
if (!productId) {
  console.error('DODO_PRODUCT_PRO_MONTHLY is empty in .env.local');
  process.exit(1);
}

// Exclude BINGHAMTON50 — that one already exists in the dashboard.
const CODES = [
  ['MICHIGAN50', 'Michigan ADHD Student Group'],
  ['WARWICK50', 'Warwick ADHD Society'],
  ['TORONTO50', 'Toronto ADHD Students Association'],
  ['CLUBADHD50', 'Club ADHD Florida Poly'],
  ['ESSEX50', 'Essex AuDHD Society'],
  ['IONA50', 'Iona Neurodiversity Club'],
  ['OREGON50', 'Oregon Neurodiversity Alliance'],
  ['ROWAN50', 'Rowan Neurodiversity Club'],
  ['UCDAVIS50', 'UC Davis Aggie Neurodiversity'],
  ['WATERLOO50', 'Waterloo Neurodivers'],
  ['CORNELL50', 'Cornell Neurodiversity Alliance'],
  ['UTSA50', 'UTSA NeuroDivergent Society'],
  ['CAMBRIDGE50', 'Cambridge ADHD Society'],
  ['RHUL50', 'Royal Holloway Neurodivergent Society'],
  ['BCU50', 'Birmingham City Neurodiverse Society'],
  ['SHEFFIELD50', 'Sheffield Neurodivergent Society'],
  ['STRATH50', 'Strathclyde Neurodiverse Students'],
  // No public club email; codes exist so these can be sent the moment a route appears.
  ['BYU50', 'BYU ADHD Club'],
  ['CHICHESTER50', 'Chichester ADHD Society'],
  ['UCL50', 'UCL ADHD Society'],
  ['SHERIDAN50', 'Sheridan ADHD Club'],
  ['ILLINOIS50', 'Illinois Actually Neurodivergent'],
  ['SURREY50', 'Surrey ADHD Society'],
];

const apply = process.argv.includes('--apply');

function bodyFor(code, club) {
  return {
    type: 'percentage',
    amount: 10000, // basis points: 100%
    code,          // <= 16 chars, uppercased
    name: `Campus pilot — ${club}`,
    usage_limit: 50,
    subscription_cycles: 4,
    restricted_to: [productId],
    customer_eligibility: 'any',
    preserve_on_plan_change: false,
  };
}

async function create(code, club) {
  const response = await fetch(`${base}/discounts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(bodyFor(code, club)),
  });

  const text = await response.text();
  if (response.ok) {
    console.log(`  created   ${code}`);
    return true;
  }
  // 409 / 422 with an existing-code message means it is already there.
  if (/already exists|duplicate/i.test(text)) {
    console.log(`  exists    ${code}`);
    return true;
  }
  console.error(`  FAILED    ${code} (${response.status}) ${text.slice(0, 200)}`);
  return false;
}

console.log(`${testMode ? 'TEST' : 'LIVE'} mode · ${base}`);
console.log(`Product: ${productId}`);
console.log(`100% off · 50 redemptions · 4 billing cycles · ${CODES.length} codes\n`);

if (!apply) {
  for (const [code, club] of CODES) {
    console.log(`  would create  ${code.padEnd(14)} ${club}`);
  }
  console.log('\nNothing sent. Re-run with --apply to create them.');
  process.exit(0);
}

let ok = 0;
for (const [code, club] of CODES) {
  if (await create(code, club)) ok += 1;
  await new Promise((resolve) => setTimeout(resolve, 250));
}

console.log(`\n${ok}/${CODES.length} ready.`);
