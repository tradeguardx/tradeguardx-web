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
 * Named everywhere, India included (owner, 2 Dec 2026: "we are not a
 * trading company, we are a kill switch" — we take no deposits, place no
 * trades for anyone and earn nothing from a broker; we only close positions
 * and lock accounts on the trader's own account). Note for the record: most
 * of these brokers are on the RBI alert list of unauthorised forex platforms
 * (checked 2 Dec 2026); the owner was told and decided to name them.
 *
 *   region 'global'  named to traders outside India only (none today)
 *   region absent    named everywhere
 */
const B = (name, m) => ({ name, q: name, m });
export const MT_BROKERS = [
  B('XM', /^xm\b|^xm[a-z0-9]*-|trading point/i),
  B('Exness', /exness/i),
  B('Vantage', /vantage/i),
  B('IC Markets', /icmarkets|ic markets|international capital markets|raw trading/i),
  B('Pepperstone', /pepperstone/i),
  B('HFM', /hf markets|hfmarkets|hotforex/i),
  B('Deriv', /deriv/i),
  B('FBS', /^fbs/i),
  B('Tickmill', /tickmill/i),
  B('OANDA', /oanda/i),
  B('Alpari', /alpari/i),
  B('Equiti', /equiti/i),
  B('Admirals', /admiral/i),
  B('FXTM', /forextime|fxtm/i),
  B('FP Markets', /fpmarkets|fp markets|first prudential/i),
  B('Eightcap', /eightcap/i),
  B('AvaTrade', /avatrade|ava trade|ava capital/i),
  B('Axi', /axicorp|^axi[-\s]/i),
  B('ThinkMarkets', /thinkmarkets|tf global/i),
  B('Octa', /octafx|octa markets|octa invest|^octa/i),
  B('BlackBull', /blackbull/i),
  B('Swissquote', /swissquote/i),
  B('Darwinex', /darwinex|tradeslide/i),
  B('GO Markets', /gomarkets|go markets/i),
  B('Hantec', /hantec/i),
  B('JustMarkets', /justmarkets|just global markets/i),
  B('RoboForex', /roboforex/i),
  B('Fusion Markets', /fusionmarkets|fusion markets|gleneagle/i),
  B('FxPro', /fxpro/i),
  B('FXCM', /fxcm/i),
  B('FOREX.com', /forex\.com|gain capital|^stonex(?!.*city ?index)/i),
  B('CMC Markets', /cmc ?markets/i),
  B('Capital.com', /capital\.com|capitalcom/i),
  B('Doo Prime', /doo ?prime|doo financial|doo technology|doo securities/i),
  B('Headway', /headway/i),
  B('Weltrade', /weltrade/i),
  B('InstaForex', /instaforex|instant trading/i),
  B('LiteFinance', /litefinance/i),
  B('NordFX', /nordfx/i),
  B('FXOpen', /fxopen/i),
  B('AMarkets', /^amarkets/i),
  B('Moneta Markets', /moneta ?markets/i),
  B('PU Prime', /pu ?prime/i),
  B('VT Markets', /vt ?markets/i),
  B('TMGM', /tmgm|trademax/i),
  B('Ultima Markets', /ultima ?markets/i),
  B('FXPrimus', /fxprimus|primus markets/i),
  B('ACY Securities', /acy ?securities|acysecurities/i),
  B('Startrader', /startrader|star trader/i),
  B('Valutrades', /valutrades/i),
  // Latin America (owner, 3 Dec 2026).
  B('Libertex', /libertex|indication investments/i),
  B('Tradeview', /tradeview/i),
  B('ActivTrades', /activtrades/i),
  B('Axiory', /axiory/i),
  // Regional names, each checked in the catalogue (3 Dec 2026).
  B('IG', /^ig markets|^ig group/i),
  B('City Index', /cityindex|city index/i),
  B('CFI', /^cfi |cfi financial|cfi international|credit financial invest/i),
  B('Century Financial', /century financial/i),
  B('MultiBank', /multibank/i),
  B('Ingot', /ingot/i),
  B('Dukascopy', /dukascopy/i),
  B('EBC', /ebc financial/i),
  B('KVB', /kvb/i),
  B('ATFX', /^at global markets|^atfx/i),
  B('Titan FX', /titan ?fx/i),
  B('BigBoss', /big ?boss/i),
  B('FXGT', /fxgt/i),
  B('ThreeTrader', /threetrader/i),
  B('Gedik Yatırım', /gedik/i),
  // Elefin Ltd. (owner, 15 Dec 2026): MT5 only, servers Elefin-Trade / Elefin-Demo.
  B('Elefin', /elefin/i),
];

/*
 * THE HERO ROW (owner, 2 Dec 2026): after "MetaTrader 4 & 5" in the homepage's
 * "Now live on" row, the brokers most traders in the visitor's country use,
 * then "+ N more · check yours". By country group; anything not listed gets
 * DEFAULT. Never Exness: it
 * already has its own chip in that row (its web terminal), and twice reads as a bug. Europe and the UK only
 * name brokers with a locally regulated company; the US only the two that
 * offer MetaTrader to US clients. Names must be FEATURED brands above.
 * Reviewed by the owner before each change; a guess here is a claim on the
 * homepage.
 */
const EU = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO'];
const HERO_GROUPS = [
  { countries: EU, brokers: ['IC Markets', 'Pepperstone', 'XM', 'Admirals', 'ActivTrades', 'Libertex'] },
  { countries: ['GB'], brokers: ['IG', 'Pepperstone', 'CMC Markets', 'City Index', 'FXCM'] },
  { countries: ['US'], brokers: ['OANDA', 'FOREX.com'] },
  { countries: ['CA'], brokers: ['OANDA', 'FOREX.com'] },
  { countries: ['AU', 'NZ'], brokers: ['IC Markets', 'Pepperstone', 'FP Markets', 'Eightcap', 'BlackBull'] },
  { countries: ['CH'], brokers: ['Swissquote', 'Dukascopy', 'IC Markets', 'Pepperstone'] },
  { countries: ['TR'], brokers: ['Gedik Yatırım', 'XM', 'InstaForex', 'Alpari'] },
  { countries: ['RU', 'BY', 'KZ', 'UZ', 'UA', 'AZ', 'GE', 'AM', 'KG', 'TJ', 'MD'], brokers: ['RoboForex', 'Alpari', 'AMarkets', 'InstaForex', 'LiteFinance'] },
  { countries: ['CN', 'HK', 'TW', 'MO'], brokers: ['Doo Prime', 'TMGM', 'VT Markets', 'EBC', 'KVB'] },
  { countries: ['JP'], brokers: ['XM', 'Titan FX', 'Axiory', 'BigBoss', 'FXGT'] },
  { countries: ['KR'], brokers: ['XM', 'Vantage', 'HFM', 'Titan FX'] },
  { countries: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'JO', 'EG', 'LB', 'MA', 'TN', 'IQ', 'DZ', 'LY'], brokers: ['XM', 'Equiti', 'CFI', 'Vantage', 'HFM'] },
  { countries: ['NG', 'KE', 'ZA', 'GH', 'TZ', 'UG', 'ZM', 'ZW', 'BW', 'CM', 'CI', 'SN', 'RW', 'ET', 'MZ', 'NA', 'MW'], brokers: ['HFM', 'Deriv', 'XM', 'FXTM', 'FBS'] },
  { countries: ['MY', 'ID', 'TH', 'VN', 'PH', 'SG', 'KH', 'MM', 'LA', 'BN'], brokers: ['XM', 'Vantage', 'FBS', 'Octa', 'InstaForex'] },
  { countries: ['BR', 'MX', 'CO', 'AR', 'CL', 'PE', 'DO', 'EC', 'VE', 'UY', 'PY', 'BO', 'GT', 'CR', 'PA', 'SV', 'HN', 'NI', 'PR', 'JM', 'TT', 'HT', 'CU'], brokers: ['XM', 'Libertex', 'Tradeview', 'Deriv', 'FBS'] },
  { countries: ['IN', 'PK', 'BD', 'LK', 'NP'], brokers: ['XM', 'Vantage', 'HFM', 'Octa'] },
];
/** Rounded down from src/content/mtCatalogue.json (1,323 companies on 2 Dec 2026); a test keeps it true. */
export const MT_MORE_LABEL = '1,000+';
export const HERO_DEFAULT = ['XM', 'Vantage', 'IC Markets', 'Pepperstone'];

/** The brokers for the hero row, by ISO country code (the /india page passes region 'in'). */
export function heroBrokersFor(country, region) {
  const c = region === 'in' && !country ? 'IN' : String(country ?? '').toUpperCase();
  const names = HERO_GROUPS.find((g) => g.countries.includes(c))?.brokers ?? HERO_DEFAULT;
  return names.filter((n) => n !== 'Exness' && MT_BROKERS.some((b) => b.name === n));
}

/**
 * Exness is shown in every country (owner, 4 Dec 2026: "old traders are
 * already there … we are only a risk engine"). Exness stopped onboarding new
 * retail clients in the EU/UK in 2019, but people who already hold an Exness
 * account there still need the kill switch. Same rule for any broker: if
 * traders have used it, we show it. Kept as a function so a real restriction
 * can be added per country later.
 */
export function exnessOffered() {
  return true;
}
/** "Available on": Exness's card and its words in the "Live on …" line. */
export function exnessCardHtml(country) {
  return exnessOffered(country)
    ? '<div class="ex-lockup-card live">\n        <span class="ex-lockup-word" style="color:var(--text)">Exness</span>\n        <span class="ex-lockup-badge live">Live now</span>\n      </div>'
    : '';
}
export function exnessAndHtml(country) {
  return exnessOffered(country) ? 'Exness and ' : '';
}
export function exnessChipHtml(country) {
  return exnessOffered(country) ? '<span class="xb-next" data-tile="exness"><img src="https://tradeguardx.com/media/2026/12/venue-exness-icon-cfe52cbb.png" alt="" class="xb-logo" width="24" height="24"><span class="xb-wordmark xb-exness">Exness</span></span>' : '';
}

/**
 * Each hero broker's name in its own brand colour, lifted where needed to
 * read on the dark banner. In plain grey, XM, Vantage, HFM and Octa looked
 * switched off next to Delta, CoinDCX, Shark and Exness (owner, 8 Dec 2026).
 * A broker that isn't listed here is shown in white, never grey.
 */
export const BROKER_COLOURS = {
  XM: '#ff5a4f',
  Vantage: '#1fc8e3',
  HFM: '#ff4d6a',
  Octa: '#5b8cff',
  'IC Markets': '#3fa9ff',
  Pepperstone: '#8b7dff',
  Deriv: '#ff5a5f',
  FXTM: '#f7b23b',
  FBS: '#4cc26a',
  Equiti: '#b28bff',
  OANDA: '#ff6a5c',
  'FOREX.com': '#3fa9ff',
  IG: '#36c2c9',
  InstaForex: '#f59e0b',
  Libertex: '#ff7a45',
};

/** The hero chips as HTML, for the landing markup (CryptoHomePage). */
export function heroBrokerChipsHtml(country, region) {
  const list = heroBrokersFor(country, region);
  if (list.length === 0) return '';
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return list.map((n) => {
    const c = BROKER_COLOURS[n];
    const style = c ? ` style="--b:${c}"` : '';
    return `<span class="xb-next xb-text xb-branded" data-tile="${esc(n)}"${style}><span class="xb-wordmark xb-broker">${esc(n)}</span></span>`;
  }).join('');
}

/** "+ 1,000+ more · check yours", last in the hero row (owner, 2 Dec 2026). */
export function heroMoreHtml() {
  return `<a class="xb-next xb-more" href="#tgx-mt-brokers">+ ${MT_MORE_LABEL} more &middot; check yours</a>`;
}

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

/**
 * THE WHOLE CATALOGUE (src/content/mtCatalogue.json, refreshed by
 * scripts/mt-catalogue.mjs): every company MetaApi can connect, with its
 * MT4 and MT5 server names. Loaded on demand, so pages that never search
 * never download it.
 */
let cataloguePromise = null;
export function loadMtCatalogue() {
  cataloguePromise ??= import('../content/mtCatalogue.json').then((m) => {
    const data = m.default ?? m;
    return { updated: data.updated, brokers: data.brokers.map(([company, mt4, mt5]) => ({ company, mt4, mt5 })) };
  });
  return cataloguePromise;
}

/** The featured brand a catalogue company belongs to, if any. */
export function brandOf(entry) {
  const hay = [entry.company, ...entry.mt4, ...entry.mt5];
  return MT_BROKERS.find((b) => hay.some((h) => b.m.test(h))) ?? null;
}

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Search the catalogue: company and server names, case- and space-blind.
 * Featured brands first, then companies whose name starts with the query.
 * Returns [{ company, brand, mt4, mt5, q }] where `q` starts the connect
 * form's server search on that broker.
 */
export function searchMtCatalogue(catalogue, query, limit = 8) {
  const q = norm(query);
  if (q.length < 2 || !catalogue) return [];
  const hits = [];
  for (const e of catalogue.brokers) {
    const names = [e.company, ...e.mt4, ...e.mt5];
    if (!names.some((n) => norm(n).includes(q))) continue;
    const brand = brandOf(e);
    const server = e.mt5[0] ?? e.mt4[0] ?? '';
    const rank = (brand && norm(brand.name).startsWith(q) ? 0 : 2) + (norm(e.company).startsWith(q) ? 0 : 1);
    hits.push({ ...e, brand, rank, q: brand ? brand.q : server.split('-')[0] || e.company });
  }
  hits.sort((a, b) => a.rank - b.rank || a.company.localeCompare(b.company));
  // One row per brand (XM has five companies): the first, with the count.
  const out = [];
  const seen = new Map();
  for (const h of hits) {
    if (h.brand) {
      const first = seen.get(h.brand.name);
      if (first) {
        first.companies += 1;
        if (h.mt4.length) first.mt4 = first.mt4.length ? first.mt4 : h.mt4;
        if (h.mt5.length) first.mt5 = first.mt5.length ? first.mt5 : h.mt5;
        continue;
      }
      const row = { ...h, companies: 1 };
      seen.set(h.brand.name, row);
      out.push(row);
    } else {
      out.push({ ...h, companies: 1 });
    }
  }
  return out.slice(0, limit);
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
