/**
 * Every rule, said as a sentence with its amounts inside it (28 Dec 2026,
 * owner: "anyone can understand by looking over it").
 *
 * The Rules page used to show each setting as a grey box with a capital label
 * ("SOFT COOLDOWN DURATION 3 hr"), and the trader had to work out what the
 * boxes meant together. A line here is read top to bottom as what will happen:
 * plain text, and `{ f: key }` where a setting is shown or typed.
 *
 *   bare    the sentence already names the unit, so the field's own suffix is dropped
 *   labels  shorter names for a choice's options, to read on from the sentence
 *   boxes   (on the rule) when editing, labelled boxes side by side in place of the lines
 *   row     (on the rule) short lines sit side by side on one line, wrapping on a phone
 *
 * A line whose setting this account does not have is left out. Wording must
 * match what the engine does; change it when the rule's behaviour changes.
 */
const f = (key, opt = {}) => ({ f: key, ...opt });

/* Short on purpose (owner, 28 Dec 2026: "this can be simple"): a few words,
   then the box. What happens at the limit is the one grey line under it. */
export const RULE_SENTENCES = {
  'daily-loss': (v) => ({
    lines: v.mode === 'amount'
      ? [['Daily loss limit', f('dailyLossAmount')], ['Warn me at', f('warningAmount')]]
      : [['Daily loss limit', f('dailyLossPct'), 'of balance'], ['Warn me at', f('warningPct')]],
    row: true,
    note: 'At the limit we close your trades and lock the account until the daily reset.',
  }),
  'max-trades-day': () => ({
    lines: [['Trades allowed in a day', f('maxTrades')]],
    note: 'After that the account locks until the daily reset.',
  }),
  'close-after-losses': (v) => ({
    lines: [
      ['After', f('consecutiveLosses'), 'losses in a row, pause for', f('cooldownHours', { bare: true }), 'hours'],
      ...(v.hardLossCount == null ? [] : [['After', f('hardLossCount'), 'in a row, lock for', f('hardCooldownHours', { bare: true }), 'hours']]),
    ],
    /* Typed in labelled boxes side by side, as it was before (owner, 28 Dec 2026). */
    boxes: [
      ['Pause after losses in a row', f('consecutiveLosses')],
      ['Pause for', f('cooldownHours')],
      ...(v.hardLossCount == null ? [] : [['Lock after losses in a row', f('hardLossCount')], ['Lock for', f('hardCooldownHours')]]),
    ],
    note: 'A winning trade resets the count.',
  }),
  'risk-per-trade': (v) => ({
    lines: [
      ['Most to risk on one trade', f(v.mode === 'amount' ? 'maxRiskAmount' : 'maxRiskPct'), f('mode', { labels: { percent: 'of my balance', amount: 'a fixed amount' } })],
      ['If a trade risks more', f('onBreach', { labels: { alert: 'Alert me only', close: 'Close that trade' } })],
    ],
    note: 'Risk is measured from your entry to your stop-loss.',
  }),
  'max-total-loss': () => ({
    lines: [['When your account falls', f('maxDrawdownPct'), 'from its highest point we send you an alert.']],
    note: 'Alert only. Nothing is closed. It does not reset each day.',
  }),
  'stop-loss-alert': () => ({
    lines: [['Alert me if a trade has no stop-loss after', f('alertDelaySeconds', { bare: true }), 'seconds']],
    note: 'Alert only. Nothing is closed.',
  }),
  'position-exit': () => ({
    lines: [
      ['Stop-loss: close all when open trades are down', f('exitLossAmount')],
      ['Take-profit: close all when they are up', f('exitProfitAmount')],
      ['Trailing profit', f('exitTrailOn')],
    ],
  }),
};

/** Added after the map so the file reads in the order the rules are listed. */
RULE_SENTENCES['trading-hours'] = () => ({
  lines: [['I trade from', f('tradeFrom'), 'to', f('tradeTo')], ['On', f('tradeDays')]],
  note: 'A trade opened outside these hours or days is closed straight away. Trades opened inside them keep running. Times are in your own timezone; leave both empty to trade all day.',
});

/** The sentences for a rule, or null when it has none (it keeps the boxes). */
export function ruleSentences(slug, values = {}) {
  const make = RULE_SENTENCES[slug];
  return make ? make(values) : null;
}
