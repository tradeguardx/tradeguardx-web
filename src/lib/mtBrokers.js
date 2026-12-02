/**
 * METATRADER BROKERS WE NAME (owner, 2 Dec 2026). The one place to change it.
 *
 * These are not venues. Every one of them connects through the one
 * MetaTrader venue ('mt' in lib/venues.js); the engine and billing never see
 * a broker. The list is what the site NAMES, so a trader who thinks "XM" or
 * "Vantage" rather than "MT5" sees straight away that their account works:
 * the homepage MetaTrader card, /metatrader, and the dashboard venue picker.
 *
 * Every name was checked against MetaApi's MT4/MT5 server catalogue
 * (28 Nov 2026). Brokers only, never prop firms (owner). "Works with" only:
 * no logos, nothing that reads as a partnership.
 *
 *   region 'global'  named to traders outside India only
 *   region absent    named everywhere
 *
 * Why 'global' for every one today: these are overseas forex/CFD brokers and
 * most are on the RBI alert list of unauthorised forex platforms (Exness,
 * FBS, OctaFX, XM, Vantage among them, checked 2 Dec 2026). Naming them on a
 * page shown to Indian traders reads as promoting them. India still gets
 * MetaTrader, as "MT4 & MT5 at any broker", and the connect form's server
 * search finds every broker. Change a row only after checking that list.
 *
 * `q` is what the connect form's server search is started with when the
 * trader picks the broker (MtConnectFlow), so it shows that broker's servers.
 */
export const MT_BROKERS = [
  { name: 'IC Markets', q: 'IC Markets', region: 'global' },
  { name: 'Pepperstone', q: 'Pepperstone', region: 'global' },
  { name: 'Exness', q: 'Exness', region: 'global' },
  { name: 'XM', q: 'XM', region: 'global' },
  { name: 'Vantage', q: 'Vantage', region: 'global' },
  { name: 'Tickmill', q: 'Tickmill', region: 'global' },
  { name: 'FXTM', q: 'FXTM', region: 'global' },
  { name: 'FBS', q: 'FBS', region: 'global' },
  { name: 'OANDA', q: 'OANDA', region: 'global' },
  { name: 'Fusion Markets', q: 'Fusion Markets', region: 'global' },
  { name: 'Admirals', q: 'Admirals', region: 'global' },
  { name: 'RoboForex', q: 'RoboForex', region: 'global' },
  { name: 'AvaTrade', q: 'AvaTrade', region: 'global' },
  { name: 'FP Markets', q: 'FP Markets', region: 'global' },
  { name: 'Eightcap', q: 'Eightcap', region: 'global' },
  { name: 'HFM', q: 'HFM', region: 'global' },
  { name: 'Axi', q: 'Axi', region: 'global' },
  { name: 'ThinkMarkets', q: 'ThinkMarkets', region: 'global' },
  { name: 'Octa', q: 'Octa', region: 'global' },
  { name: 'Deriv', q: 'Deriv', region: 'global' },
  { name: 'BlackBull', q: 'BlackBull', region: 'global' },
  { name: 'IG', q: 'IG', region: 'global' },
  { name: 'Swissquote', q: 'Swissquote', region: 'global' },
  { name: 'Darwinex', q: 'Darwinex', region: 'global' },
  { name: 'GO Markets', q: 'GO Markets', region: 'global' },
  { name: 'Hantec', q: 'Hantec', region: 'global' },
  { name: 'JustMarkets', q: 'JustMarkets', region: 'global' },
  { name: 'Errante', q: 'Errante', region: 'global' },
];

/** The brokers to NAME in a region ('in' | 'global'). An unknown region gets the global list. */
export function mtBrokersFor(region) {
  const r = region === 'in' ? 'in' : 'global';
  return MT_BROKERS.filter((b) => !b.region || b.region === r);
}

/** The best-known few, for a one-line mention ("XM, Vantage, IC Markets …"). */
export const MT_BROKERS_HEADLINE = ['XM', 'Vantage', 'IC Markets', 'Exness', 'Pepperstone'];

/** Matches for the picker's search box: by name, case- and space-insensitive. */
export function searchMtBrokers(query, region) {
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const q = norm(query);
  if (!q) return [];
  return mtBrokersFor(region).filter((b) => norm(b.name).includes(q));
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The broker pills as HTML, for the landing pages' marquee. */
export function mtBrokerPillsHtml(region = 'global') {
  return mtBrokersFor(region).map((b) => `<li class="bm-pill">${esc(b.name)}</li>`).join('');
}

/* Handing the picked broker from the venue picker to MtConnectFlow, which
   mounts on another screen. Session only; read once. */
const HINT_KEY = 'tgx.mtBrokerHint';
export function setMtBrokerHint(q) {
  try { sessionStorage.setItem(HINT_KEY, q); } catch { /* private mode: no hint */ }
}
/** Read without clearing: safe in a useState initialiser (StrictMode runs it twice). */
export function peekMtBrokerHint() {
  try { return sessionStorage.getItem(HINT_KEY) || ''; } catch { return ''; }
}
export function clearMtBrokerHint() {
  try { sessionStorage.removeItem(HINT_KEY); } catch { /* nothing to clear */ }
}
