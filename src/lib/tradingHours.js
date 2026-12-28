/**
 * Trading hours (28 Dec 2026): the hours and days a trader lets themself
 * trade. Mirrors the engine (src/rules/tradingHours.ts) and user-service
 * tradingHoursRefusal; change all three together.
 */
export const DAYS = [
  { key: 'mon', label: 'Mon' }, { key: 'tue', label: 'Tue' }, { key: 'wed', label: 'Wed' }, { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' }, { key: 'sat', label: 'Sat' }, { key: 'sun', label: 'Sun' },
];
const KEYS = DAYS.map((d) => d.key);

const minutes = (v) => {
  const m = typeof v === 'string' ? /^(\d{1,2}):(\d{2})$/.exec(v.trim()) : null;
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h <= 23 && min <= 59 ? h * 60 + min : null;
};

/** The ticked days, in week order, whatever shape they were saved in. */
export function daysOf(v) {
  const list = Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? v.split(',') : [];
  const set = new Set(list.map((d) => String(d).trim().toLowerCase().slice(0, 3)));
  return KEYS.filter((k) => set.has(k));
}

/** "Mon–Fri", "every day", "Tue, Thu". */
export function daysText(v) {
  const days = daysOf(v);
  if (days.length === 7) return 'every day';
  if (days.length === 0) return 'no day';
  const join = days.join();
  if (join === 'mon,tue,wed,thu,fri') return 'Mon–Fri';
  if (join === 'sat,sun') return 'Sat–Sun';
  return days.map((k) => DAYS.find((d) => d.key === k).label).join(', ');
}

/** Why these settings cannot be saved, or null. */
export function tradingHoursError(cfg = {}) {
  const blank = (v) => v == null || v === '';
  if (blank(cfg.tradeFrom) !== blank(cfg.tradeTo)) return 'Set both a start and an end time, or leave both empty.';
  const hours = !blank(cfg.tradeFrom);
  if (hours) {
    const a = minutes(cfg.tradeFrom);
    const b = minutes(cfg.tradeTo);
    if (a == null || b == null) return 'Enter the times as hours and minutes, like 09:30.';
    if (a === b) return 'The start and the end time cannot be the same.';
  }
  const days = daysOf(cfg.tradeDays);
  if (days.length === 0) return 'Tick at least one day you trade.';
  if (!hours && days.length === 7) return 'Set your trading hours, or untick the days you do not trade.';
  return null;
}

/** "09:00–21:00, Mon–Fri" / "all day, Tue–Sun". */
export function tradingHoursText(cfg = {}) {
  const hours = minutes(cfg.tradeFrom) != null && minutes(cfg.tradeTo) != null ? `${cfg.tradeFrom}–${cfg.tradeTo}` : 'all day';
  return `${hours}, ${daysText(cfg.tradeDays)}`;
}
