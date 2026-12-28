import { ruleNameOf } from './lifecycle';

/**
 * How every alert the engine (and user-service) writes is shown: the toast's
 * kicker, colour, headline and button, and the bell row's title.
 *
 * Decided by the alert's TYPE, not its severity (18 Dec 2026). Severity alone
 * gave every "warning" the headline "{rule}: getting close" and every
 * "critical" a red "LIMIT HIT": a blocked trade read "Cooldown: getting
 * close", a missing stop-loss "Stop-loss alert: getting close", the user's
 * own disconnect "Enforcement: getting close", a profit target "LIMIT HIT",
 * and "positions could not be closed yet" offered "Share this save".
 *
 * tone: red = the guard acted or could not; amber = heads-up; mint = good news.
 * share: only where the guard stepped in and it worked.
 */
const LIVE = { label: 'See what happened', to: '/dashboard/live' };
const OPEN_LIVE = { label: 'Open Live guard', to: '/dashboard/live' };
const CONNECT = { label: 'Check connection', to: '/dashboard/connect' };
const RULES = { label: 'Open rules', to: '/dashboard/rules' };

const crit = (b) => String(b?.severity).toLowerCase() === 'critical';

const VIEWS = {
  daily_loss_exceeded: () => ({ icon: 'down', kicker: 'Limit hit', tone: 'red', title: 'Daily loss limit hit', head: (a) => `Daily loss limit hit on ${a}`, go: LIVE, share: true }),
  daily_loss_warning: () => ({ icon: 'down', kicker: 'Warning', tone: 'amber', title: 'Daily loss: getting close', head: (a) => `Daily loss limit: getting close on ${a}`, go: OPEN_LIVE }),
  position_exit_loss: () => ({ icon: 'down', kicker: 'Positions closed', tone: 'amber', title: 'Combined SL hit: positions closed', head: (a) => `Combined SL hit on ${a}`, go: OPEN_LIVE }),
  position_exit_profit: () => ({ icon: 'target', kicker: 'Positions closed', tone: 'mint', title: 'Combined TP hit: positions closed', head: (a) => `Combined TP hit on ${a}`, go: OPEN_LIVE }),
  position_exit_trail: () => ({ icon: 'target', kicker: 'Positions closed', tone: 'mint', title: 'Trailing profit hit: positions closed', head: (a) => `Trailing profit hit on ${a}`, go: OPEN_LIVE }),
  position_trail_on: () => ({ icon: 'lock', kicker: 'Trailing on', tone: 'mint', title: 'Trailing profit is on', head: (a) => `Trailing profit is on for ${a}`, go: OPEN_LIVE }),
  max_trades_day_lockout: () => ({ icon: 'limit', kicker: 'Limit hit', tone: 'red', title: 'Trade limit reached', head: (a) => `Trade limit reached on ${a}`, go: LIVE, share: true }),
  max_trades_day_exceeded: () => ({ icon: 'limit', kicker: 'Over your cap', tone: 'amber', title: 'More trades than your daily cap', head: (a) => `More trades than your daily cap on ${a}`, go: RULES }),
  consecutive_losses_exceeded: () => ({ icon: 'streak', kicker: 'Locked', tone: 'red', title: 'Losing streak: locked', head: (a) => `Losing streak: ${a} is locked`, go: LIVE, share: true }),
  max_total_loss_exceeded: () => ({ icon: 'down', kicker: 'Limit hit', tone: 'red', title: 'Max total loss hit', head: (a) => `Max total loss hit on ${a}`, go: LIVE, share: true }),
  risk_per_trade_exceeded: (b) => (crit(b)
    ? { icon: 'rules', kicker: 'Trade closed', tone: 'red', title: 'Risk per trade: trade closed', head: (a) => `Trade over your risk limit closed on ${a}`, go: LIVE, share: true }
    : { icon: 'rules', kicker: 'Over your risk', tone: 'amber', title: 'Stop risks more than your limit', head: (a) => `A stop risks more than your limit on ${a}`, go: OPEN_LIVE }),
  missing_stop_loss: () => ({ icon: 'clock', kicker: 'No stop-loss', tone: 'amber', title: 'Trade without a stop-loss', head: (a) => `Trade without a stop-loss on ${a}`, go: OPEN_LIVE }),
  trade_closed_outside_hours: () => ({ icon: 'clock', kicker: 'Outside hours', tone: 'amber', title: 'Trade closed: outside your trading hours', head: (a) => `Trade closed outside your trading hours on ${a}`, go: LIVE }),
  trade_blocked_cooldown: () => ({ icon: 'lock', kicker: 'Blocked', tone: 'red', title: 'Trade closed during your lock', head: (a) => `Trade closed during your lock on ${a}`, go: LIVE, share: true }),
  manual_lock_started: () => ({ icon: 'lock', kicker: 'Lock on', tone: 'amber', title: 'Kill switch on', head: (a) => `Kill switch on for ${a}`, go: OPEN_LIVE }),
  manual_lock_closing: () => ({ icon: 'lock', kicker: 'Lock on', tone: 'red', title: 'Lock started: closing trades', head: (a) => `Lock started on ${a}: closing trades`, go: LIVE }),
  daily_target_reached: () => ({ icon: 'target', kicker: 'Target reached', tone: 'mint', title: 'Daily target reached', head: (a) => `Daily target reached on ${a}`, go: OPEN_LIVE, share: true }),
  daily_target_closed: () => ({ icon: 'target', kicker: 'Target reached', tone: 'mint', title: 'Daily target reached: trades closed', head: (a) => `Daily target reached on ${a}`, go: OPEN_LIVE, share: true }),
  profit_lock_hit: () => ({ icon: 'target', kicker: 'Profit kept', tone: 'mint', title: 'Profit lock: day locked', head: (a) => `Profit lock kept your gains on ${a}`, go: OPEN_LIVE, share: true }),
  profit_lock_floor: () => ({ icon: 'lock', kicker: 'Profit lock on', tone: 'mint', title: 'Profit lock on', head: (a) => `Profit lock on for ${a}`, go: OPEN_LIVE }),
  kill_switch_incomplete: () => ({ icon: 'clock', kicker: 'Not closed yet', tone: 'red', title: 'Positions still open', head: (a) => `Positions still open on ${a}`, go: LIVE }),
  instrument_not_closable: () => ({ icon: 'cross', kicker: 'Not closed', tone: 'red', title: 'A trade could not be closed', head: (a) => `A trade could not be closed on ${a}`, go: LIVE }),
  trade_not_blocked: () => ({ icon: 'cross', kicker: 'Not blocked', tone: 'red', title: 'Trade not blocked', head: (a) => `Trade not blocked on ${a}`, go: LIVE }),
  protection_disconnected: () => ({ icon: 'key', kicker: 'Not protected', tone: 'red', title: 'Disconnected', head: (a) => `${a} is not protected`, go: CONNECT }),
  protection_restored: () => ({ icon: 'shield', kicker: 'Protected again', tone: 'mint', title: 'Protected again', head: (a) => `${a} is protected again`, go: OPEN_LIVE }),
  live_pnl_paused: () => ({ icon: 'eye', kicker: 'Live P&L paused', tone: 'amber', title: 'Live P&L paused', head: (a) => `Live P&L paused on ${a}`, go: OPEN_LIVE }),
  admin_unlock: () => ({ icon: 'lock', kicker: 'Support', tone: 'neutral', title: 'Lock lifted by support', head: (a) => `Lock lifted by support on ${a}`, go: OPEN_LIVE }),
  admin_relock: () => ({ icon: 'lock', kicker: 'Support', tone: 'neutral', title: 'Lock restored by support', head: (a) => `Lock restored by support on ${a}`, go: OPEN_LIVE }),
};

/** One view for any alert. `account` is the account's display name. */
export function alertView(b, account = 'your account') {
  const type = String(b?.breachType || '');
  if (type === 'enforcement_unavailable') {
    const plan = b?.context?.reason === 'unentitled';
    return {
      kicker: 'Not enforced', tone: 'amber', icon: 'alert',
      title: `${ruleNameOf(b?.ruleSlug)} reached · not enforced`,
      headline: `${ruleNameOf(b?.ruleSlug)} reached on ${account}`,
      go: plan ? { label: 'See plans', to: '/dashboard/account/billing' } : OPEN_LIVE,
      share: false,
    };
  }
  if (/_key_invalid$/.test(type)) {
    const lock = b?.context?.lockBypassed === true;
    return lock
      ? { kicker: 'Lock not enforced', tone: 'red', icon: 'key', title: 'Lock no longer enforced', headline: `Your lock is no longer enforced on ${account}`, go: CONNECT, share: false }
      : { kicker: 'Not protected', tone: 'red', icon: 'key', title: 'Connection lost', headline: `${account} is not protected`, go: CONNECT, share: false };
  }
  const v = VIEWS[type]?.(b);
  if (v) {
    return { kicker: v.kicker, tone: v.tone, icon: v.icon ?? 'alert', title: v.title, headline: v.head(account), go: v.go, share: v.share === true };
  }
  // Anything new the engine starts writing: severity decides, and the words
  // never claim a limit was hit when we do not know that it was.
  const name = ruleNameOf(b?.ruleSlug || type);
  const sev = String(b?.severity).toLowerCase();
  if (sev === 'critical') return { kicker: 'Alert', tone: 'red', icon: 'alert', title: name, headline: `${name} on ${account}`, go: LIVE, share: false };
  if (sev === 'warning') return { kicker: 'Heads-up', tone: 'amber', icon: 'alert', title: name, headline: `${name} on ${account}`, go: OPEN_LIVE, share: false };
  return { kicker: 'Update', tone: 'neutral', icon: 'bell', title: name, headline: `${name} on ${account}`, go: OPEN_LIVE, share: false };
}

/**
 * The message without a lead-in the headline already says: "Daily loss limit
 * hit: down 4.00 USD…" under "Daily loss limit hit on Main" reads as
 * "Down 4.00 USD…". Only a lead-in ending in a colon, and only when the
 * headline or title starts with exactly those words.
 */
export function alertBody(message, view) {
  const msg = String(message ?? '');
  const m = msg.match(/^([^:.]{3,60}):\s+(\S[\s\S]*)$/);
  if (!m) return msg;
  const lead = m[1].trim().toLowerCase();
  const said = [view?.headline, view?.title].some((h) => String(h ?? '').toLowerCase().startsWith(lead));
  return said ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : msg;
}
