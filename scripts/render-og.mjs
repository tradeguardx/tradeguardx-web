// Renders the share images (1200x630) from the templates below.
// Run with: node scripts/render-og.mjs
// Keep them true for every visitor: no country claims, no local currency beyond
// an example, no latency figures, and only venues that are live today.
import puppeteer from 'puppeteer';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

// The brand tile from public/favicon.svg (dark tile, mint shield).
const SHIELD = `<svg width="52" height="52" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0f2f30"/><g transform="translate(6.4 6.6) scale(.8)" fill="none" stroke="#00d4aa" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"><path d="M32 6C38.5 9.5 45.5 11 53 11V30C53 44.5 44 53.5 32 59 20 53.5 11 44.5 11 30V11C18.5 11 25.5 9.500 32 6Z"/><path d="M23 32.5 29.5 39 41.5 27"/></g></svg>`;

const row = (t) => `<li><i>✓</i>${t}</li>`;

const page = ({ line1, line2, sub, venues }) => `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=block" rel="stylesheet">
<style>
/* White, like the site since 13 Dec 2026: Inter only, ink on white, mint wash. */
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:630px;overflow:hidden;font-family:Inter,Arial,sans-serif;color:#0a1120;background:radial-gradient(760px 460px at 8% 0,rgba(0,212,170,.20),transparent 68%),radial-gradient(700px 480px at 100% 100%,rgba(56,132,255,.10),transparent 65%),#fff;padding:44px 56px;position:relative}
.brand{display:flex;align-items:center;gap:14px;font:800 28px Inter,Arial;letter-spacing:-.02em}
.brand b{color:#00a685}
h1{font:800 64px/1.05 Inter,Arial;margin-top:28px;letter-spacing:-.04em;width:640px}
h1 b{color:#00a685;font-weight:800;display:block}
.sub{font-size:23px;line-height:1.42;color:#465568;margin-top:20px;width:590px}
.k{position:absolute;left:56px;top:440px;font:700 12px Inter,Arial;letter-spacing:.18em;color:#5b6a80}
.v{position:absolute;left:56px;top:464px;display:flex;gap:10px;font:600 17px Inter,Arial;color:#0a1120}
.v span{background:#fff;border:1px solid rgba(10,17,32,.12);border-radius:999px;padding:7px 14px}
.card{position:absolute;right:60px;top:128px;width:430px;height:312px;border-radius:26px;padding:26px;background:#fff;border:1px solid rgba(198,45,36,.28);box-shadow:0 1px 2px rgba(10,17,32,.05),0 40px 80px -36px rgba(10,17,32,.35)}
.fired{font:700 13px Inter,Arial;letter-spacing:.14em;color:#c62d24}
.fired:before{content:'';display:inline-block;width:10px;height:10px;border-radius:50%;background:#c62d24;margin-right:10px;box-shadow:0 0 0 4px rgba(198,45,36,.16)}
.lim{margin-top:22px;border:1px solid rgba(10,17,32,.08);background:#f6f7f9;border-radius:14px;padding:18px;display:flex;justify-content:space-between;align-items:flex-end}
.lim small{font-size:16px;color:#5b6a80;display:block;margin-bottom:8px}
.lim span{font:800 32px Inter,Arial;letter-spacing:-.02em;color:#c62d24}
.lim em{font:700 11px Inter,Arial;font-style:normal;letter-spacing:.1em;color:#c62d24;border:1px solid rgba(198,45,36,.4);border-radius:8px;padding:5px 8px}
ul{list-style:none;margin-top:22px}
li{font-size:17px;color:#2f3d52;display:flex;align-items:center;gap:12px;margin-bottom:15px}
li i{font-style:normal;width:22px;height:22px;border-radius:999px;display:grid;place-items:center;font-size:12px;color:#00755f;background:rgba(0,184,148,.16)}
.foot{position:absolute;left:56px;right:56px;bottom:30px;border-top:1px solid rgba(10,17,32,.09);padding-top:20px;display:flex;gap:30px;font-size:17px;color:#5b6a80}
.foot u{margin-left:auto;text-decoration:none;font:700 18px Inter,Arial;color:#00755f}
</style></head><body>
<div class="brand">${SHIELD}<span>TradeGuard<b>X</b></span></div>
<h1>${line1}<b>${line2}</b></h1>
<p class="sub">${sub}</p>
<div class="k">WORKS ON</div>
<div class="v">${venues.map((v) => `<span>${v}</span>`).join('')}</div>
<div class="card">
  <div class="fired">KILL SWITCH FIRED</div>
  <div class="lim"><div><small>Daily loss limit</small><span>−$200</span></div><em>BREACHED</em></div>
  <ul>${row('Open orders cancelled')}${row('Positions closed at market')}${row('Account locked until your reset')}</ul>
</div>
<div class="foot"><span>Runs on our servers</span><span>Web, phone and bots</span><u>tradeguardx.com</u></div>
</body></html>`;

const SUB = 'Set your daily loss limit once. Break it and we close your positions and lock the account.';

const IMAGES = [
  {
    out: 'public/og-image.png',
    line1: 'The kill switch for',
    line2: 'your trading day.',
    sub: SUB,
    venues: ['MetaTrader 4 & 5', 'Exness', 'Delta', 'Bybit', 'CoinDCX'],
  },
  {
    out: 'public/og/crypto-kill-switch.png',
    line1: 'The crypto kill',
    line2: 'switch for futures.',
    sub: SUB,
    venues: ['Delta', 'CoinDCX', 'Shark', 'Bybit'],
  },
];

const browser = await puppeteer.launch({ headless: true });
for (const img of IMAGES) {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await tab.setContent(page(img), { waitUntil: 'networkidle0' });
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ type: 'png', path: path.join(ROOT, img.out) });
  await tab.close();
  console.log('wrote', img.out);
}
await browser.close();
