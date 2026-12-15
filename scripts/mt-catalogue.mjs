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
export const NOT_A_BROKER = /fund|prop|ftmo|challenge|evaluat|5ers|topstep|apex trader|e8markets|fxify|alpha capital|maven|instant ?funding|goat|lux trading|city traders|audacity|kortana|myfxfunds|seacrest|fintokei|hedge|five percent|\bspc\b|\bslp\b/i;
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
    let r;
    try {
      r = await fetch(`${HOST}/known-mt-servers/${version}/search?query=${encodeURIComponent(q)}`, {
        headers: { 'auth-token': token },
      });
    } catch {
      await sleep(2000 * 2 ** attempt); // network blip: retry like a 5xx
      continue;
    }
    if (r.status === 429 || r.status >= 500) {
      await sleep(2000 * 2 ** attempt);
      continue;
    }
    if (!r.ok) throw new Error(`MT${version} "${q}": HTTP ${r.status}`);
    return r.json();
  }
  throw new Error(`MT${version} "${q}": still rate-limited`);
}

const brokers = new Map(); // company -> { mt4: Set, mt5: Set }
function save() {
  const rows = cleanRows([...brokers.entries()]
    .map(([c, v]) => [c, [...v.mt4].sort(), [...v.mt5].sort()])
    .sort((a, b) => a[0].localeCompare(b[0])));
  writeFileSync(file, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), brokers: rows }));
  return rows;
}
const add = (company, version, list) => {
  if (!Array.isArray(list)) return;
  if (!brokers.has(company)) brokers.set(company, { mt4: new Set(), mt5: new Set() });
  for (const s of list) if (typeof s === 'string') brokers.get(company)[`mt${version}`].add(s);
};

/*
 * --deepen (owner, 5 Dec 2026: "can't we show all the accounts?"): MetaApi's
 * search returns at most 10 servers per company and is fuzzy ("XMGlobal-MT5 2"
 * returns only MT5 2, never MT5 20), so a broker with more than 10 servers is
 * always cut short. For every company that hit the cap, take each numbered
 * name ("XMGlobal-MT5 18" -> stem "XMGlobal-MT5 ") and ask for stem+1, stem+2,
 * ... by exact name, until 12 numbers in a row past the highest known miss.
 * Starts from the current file, so run it after (or instead of) a full refresh.
 */
async function deepen() {
  const cur = JSON.parse(readFileSync(file, 'utf8'));
  for (const [c, mt4, mt5] of cur.brokers) { add(c, 4, mt4); add(c, 5, mt5); }
  const stems = new Map(); // `${version}|${stem}` -> highest known number
  for (const [, v] of brokers) {
    for (const version of [4, 5]) {
      const list = [...v[`mt${version}`]];
      if (list.length < 10) continue;
      for (const srv of list) {
        const m = /^(.*?)(\d+)$/.exec(srv);
        if (!m) continue;
        const k = `${version}|${m[1]}`;
        stems.set(k, Math.max(stems.get(k) ?? 0, Number(m[2])));
      }
    }
  }
  let found = 0;
  let calls = 0;
  for (const [k, maxKnown] of stems) {
    const [vs, stem] = [k.slice(0, 1), k.slice(2)];
    const version = Number(vs);
    let misses = 0;
    for (let n = 1; n <= 200 && (n <= maxKnown || misses < 12); n++) {
      const name = stem + n;
      const known = [...brokers.values()].some((v) => v[`mt${version}`].has(name));
      if (known) { misses = 0; continue; }
      const data = await search(version, name);
      calls++;
      let hit = false;
      for (const [company, list] of Object.entries(data ?? {})) {
        if (Array.isArray(list) && list.includes(name)) { add(company, version, [name]); hit = true; }
      }
      if (hit) { found++; misses = 0; } else misses++;
      await sleep(150);
    }
    console.error(`${stem} (MT${version}): ${found} new so far, ${calls} calls`);
    save(); // a long run keeps what it found if it stops
  }
  return found;
}

let done = 0;
const deepOnly = process.argv.includes('--deepen');
if (deepOnly) console.error(`deepen: ${await deepen()} servers added`);
for (const version of deepOnly ? [] : [5, 4]) {
  for (const q of terms) {
    const data = await search(version, q);
    for (const [company, servers] of Object.entries(data ?? {})) add(company, version, servers);
    done++;
    if (done % 25 === 0) console.error(`${done}/${terms.length * 2} searches, ${brokers.size} companies`);
    await sleep(250);
  }
}

// Compact: [company, [mt4 servers], [mt5 servers]], sorted by company.
const rows = save();
// A full refresh is cut short at 10 servers per company too: run --deepen after it.
const servers = rows.reduce((n, r) => n + r[1].length + r[2].length, 0);
console.log(`${rows.length} companies, ${servers} servers -> src/content/mtCatalogue.json`);
