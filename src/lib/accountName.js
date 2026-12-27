/**
 * A name for a new account, so setup does not stop to ask for one (owner,
 * 27 Dec 2026): the exchange plus a short word, e.g. "Delta Falcon". It is
 * only a label; they rename it in Accounts whenever they like. Never the same
 * as one of their other accounts.
 */
const WORDS = ['Falcon', 'Atlas', 'Orion', 'Nova', 'Comet', 'Summit', 'Harbor', 'Cedar', 'Aurora', 'Vertex', 'Zenith', 'Lynx', 'Ember', 'Granite', 'Willow', 'Sterling'];

export function randomAccountName(venueName, takenNames = [], random = Math.random) {
  const base = String(venueName || 'My').trim() || 'My';
  const taken = new Set(takenNames.map((n) => String(n ?? '').trim().toLowerCase()));
  const start = Math.floor(random() * WORDS.length);
  for (let i = 0; i < WORDS.length; i++) {
    const name = `${base} ${WORDS[(start + i) % WORDS.length]}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
  for (let n = 2; ; n++) {
    const name = `${base} ${WORDS[start]} ${n}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}
