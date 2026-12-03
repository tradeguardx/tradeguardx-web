#!/usr/bin/env node
/**
 * Refresh src/content/mtCatalogue.json: every broker company and server in
 * MetaApi's MT4/MT5 catalogue, for the "Check your broker" search on the
 * homepage, /metatrader and the venue picker (lib/mtBrokers.js).
 *
 * MetaApi has no "list all" call, only GET /known-mt-servers/{4|5}/search,
 * capped per broker. So this searches many short terms and merges. It backs
 * off and retries on 429.
 *
 * Run (token never printed, never committed):
 *   MT_TOKEN=$(aws ssm get-parameter --region ap-south-1 \
 *     --name /tradeguardx/prod/mt/metaapi_token --with-decryption \
 *     --query Parameter.Value --output text) node scripts/mt-catalogue.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

/*
 * Never prop firms, funds or evaluation programmes (owner): MetaApi lists
 * them beside brokers. Dropped by company name, and their servers dropped
 * from brokers that run one too (OANDA's "OANDA-Prop Trader").
 */
export const NOT_A_BROKER = /fund|prop|ftmo|challenge|evaluat|5ers|topstep|apex trader|e8markets|fxify|alpha capital|maven|instant ?funding|goat|lux trading|city traders|audacity|kortana|myfxfunds|seacrest|fintokei|hedge|\bspc\b|\bslp\b/i;
export function cleanRows(rows) {
  return rows
    .filter(([company]) => !NOT_A_BROKER.test(company))
    .map(([company, mt4, mt5]) => [company, mt4.filter((x) => !NOT_A_BROKER.test(x)), mt5.filter((x) => !NOT_A_BROKER.test(x))])
    .filter(([company, mt4, mt5]) => company !== 'null' && (mt4.length || mt5.length));
}
const file = new URL('../src/content/mtCatalogue.json', import.meta.url);
if (process.argv.includes('--clean-only')) {
  const cur = JSON.parse(readFileSync(file, 'utf8'));
  const rows = cleanRows(cur.brokers);
  writeFileSync(file, JSON.stringify({ updated: cur.updated, brokers: rows }));
  console.log(`cleaned: ${cur.brokers.length} -> ${rows.length} companies`);
  process.exit(0);
}

const HOST = 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai';
const token = process.env.MT_TOKEN;
if (!token && !process.argv.includes('--clean-only')) {
  console.error('MT_TOKEN is not set');
  process.exit(1);
}

const alnum = [...'abcdefghijklmnopqrstuvwxyz0123456789'];
const words = ['mt', 'fx', 'trade', 'markets', 'capital', 'global', 'live', 'demo', 'real', 'server', 'prime', 'pro',
  'invest', 'ltd', 'group', 'finance', 'forex', 'securities', 'broker', 'limited', 'ecn', 'cent', 'gold', 'asia',
  'europe', 'uk', 'au', 'za', 'sv', 'mu', 'bvi', 'llc', 'inc', 'corp', 'international', 'financial', 'fintech'];
// Two-letter terms catch brokers that one letter misses under the per-query cap.
const pairs = [];
for (const a of 'abcdefghijklmnopqrstuvwxyz') for (const b of 'aeiou') pairs.push(a + b);
const terms = [...new Set([...alnum, ...words, ...pairs])];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function search(version, q) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await fetch(`${HOST}/known-mt-servers/${version}/search?query=${encodeURIComponent(q)}`, {
      headers: { 'auth-token': token },
    });
    if (r.status === 429) {
      await sleep(2000 * 2 ** attempt);
      continue;
    }
    if (!r.ok) throw new Error(`MT${version} "${q}": HTTP ${r.status}`);
    return r.json();
  }
  throw new Error(`MT${version} "${q}": still rate-limited`);
}

const brokers = new Map(); // company -> { mt4: Set, mt5: Set }
let done = 0;
for (const version of [5, 4]) {
  for (const q of terms) {
    const data = await search(version, q);
    for (const [company, servers] of Object.entries(data ?? {})) {
      if (!Array.isArray(servers)) continue;
      if (!brokers.has(company)) brokers.set(company, { mt4: new Set(), mt5: new Set() });
      for (const s of servers) if (typeof s === 'string') brokers.get(company)[`mt${version}`].add(s);
    }
    done++;
    if (done % 25 === 0) console.error(`${done}/${terms.length * 2} searches, ${brokers.size} companies`);
    await sleep(250);
  }
}

// Compact: [company, [mt4 servers], [mt5 servers]], sorted by company.
const rows = cleanRows([...brokers.entries()]
  .map(([c, v]) => [c, [...v.mt4].sort(), [...v.mt5].sort()])
  .sort((a, b) => a[0].localeCompare(b[0])));
writeFileSync(file, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), brokers: rows }));
const servers = rows.reduce((n, r) => n + r[1].length + r[2].length, 0);
console.log(`${rows.length} companies, ${servers} servers -> src/content/mtCatalogue.json`);
