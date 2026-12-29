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

/*
 * Trading hours as a lock (29 Dec 2026): outside the hours the account is
 * closed to new trades and the rule itself cannot be changed. The same
 * reading as the engine and user-service (tradingHoursNow.ts). Times are in
 * the ACCOUNT's timezone, the one the engine uses.
 */
const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function hoursOf(cfg) {
  if (!cfg) return null;
  const start = minutes(cfg.tradeFrom);
  const end = minutes(cfg.tradeTo);
  const hours = start != null && end != null && start !== end;
  const picked = new Set(daysOf(cfg.tradeDays).map((k) => WEEK.indexOf(k)));
  const days = picked.size > 0 && picked.size < 7 ? picked : null;
  if (!hours && !days) return null;
  return { start: hours ? start : null, end: hours ? end : null, days: days ?? new Set([0, 1, 2, 3, 4, 5, 6]) };
}

function localDayAndMinutes(at, timezone) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone || 'UTC', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at);
    const get = (t) => parts.find((p) => p.type === t)?.value ?? '';
    const day = WEEK.indexOf(get('weekday').toLowerCase().slice(0, 3));
    const mins = Number(get('hour')) * 60 + Number(get('minute'));
    if (day < 0 || !Number.isFinite(mins)) throw new Error('unreadable');
    return { day, mins };
  } catch {
    return { day: at.getUTCDay(), mins: at.getUTCHours() * 60 + at.getUTCMinutes() };
  }
}

function openAt(p, day, mins) {
  if (p.start == null || p.end == null) return p.days.has(day);
  if (p.start < p.end) return p.days.has(day) && mins >= p.start && mins < p.end;
  if (mins >= p.start) return p.days.has(day);
  if (mins < p.end) return p.days.has((day + 6) % 7);
  return false;
}

/** { set, open, nextOpen }: may a new trade be opened now, and if not, when next. */
export function tradingHoursStatus(cfg, at, timezone) {
  const p = hoursOf(cfg);
  if (!p) return { set: false, open: true, nextOpen: null };
  const { day, mins } = localDayAndMinutes(at, timezone);
  if (openAt(p, day, mins)) return { set: true, open: true, nextOpen: null };
  for (let k = 1; k <= 8 * 1440; k++) {
    const m = mins + k;
    if (openAt(p, (day + Math.floor(m / 1440)) % 7, m % 1440)) {
      const next = new Date(at.getTime() + k * 60000);
      next.setSeconds(0, 0);
      return { set: true, open: false, nextOpen: next };
    }
  }
  return { set: true, open: false, nextOpen: null };
}

/** A just-saved rule can still be corrected for this long (the server's grace). */
const GRACE_MS = 15 * 60000;

/**
 * The account's trading hours right now, from its rules bundle: null when the
 * rule is off or says nothing; otherwise { open, nextOpen, held }. `held` is
 * true when the rule itself cannot be changed (closed, and not just saved).
 */
export function tradingHoursNow(bundle, nowMs, timezone) {
  const inst = (bundle?.instances ?? []).find((i) => i?.templateSlug === 'trading-hours');
  if (!inst || inst.enabled === false || !Number.isFinite(nowMs)) return null;
  const st = tradingHoursStatus(inst.config, new Date(nowMs), timezone);
  if (!st.set) return null;
  const saved = inst.updatedAt ? Date.parse(inst.updatedAt) : NaN;
  const fresh = Number.isFinite(saved) && nowMs - saved < GRACE_MS;
  return { open: st.open, nextOpen: st.nextOpen, held: !st.open && !fresh };
}
