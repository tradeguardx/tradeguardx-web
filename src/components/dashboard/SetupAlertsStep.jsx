import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useGuard } from '../../context/GuardContext';
import { useToast } from '../common/ToastProvider';
import { fetchNotificationSettings, updateNotificationSettings, createTelegramBindingLink } from '../../api/notificationsApi';
import { WhatsappCard } from './WhatsappOptIn';
import { sx } from './shell/sx';
import Switch from './shell/Switch';
import StatusLabel from './shell/StatusLabel';
import { openLater } from '../../lib/openLater';

/**
 * Setup, after the rules: where the guard tells you what it did (owner,
 * 29 Dec 2026: "after rule can we have alert section also").
 *
 * The guard closes trades and locks the account whether or not anyone is
 * watching, so a trader with no alert channel finds out by opening the
 * exchange. Three channels, each one press: WhatsApp, Telegram, email. None is
 * required and the step never blocks: everything here is also on the Alerts
 * page.
 */
const ICON_WRAP = 'flex:none;width:34px;height:34px;border-radius:10px;background:var(--surface-2);border:1px solid var(--line);display:grid;place-items:center';
const ROW = 'display:flex;align-items:center;gap:14px;padding:16px 20px;flex-wrap:wrap';

export default function SetupAlertsStep({ next = 'done', onContinue }) {
  const { session, user } = useAuth();
  const { refresh } = useGuard();
  const toast = useToast();
  const accessToken = session?.access_token;
  const [s, setS] = useState(null);
  const [waOn, setWaOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);

  /* setS only ever runs after the answer arrives, never during an effect. */
  const load = useCallback((signal) => {
    if (!accessToken) return Promise.resolve();
    return fetchNotificationSettings({ accessToken, signal }).then((r) => { if (r) setS(r); }).catch(() => { /* keep what we have */ });
  }, [accessToken]);
  useEffect(() => {
    const c = new AbortController();
    void load(c.signal);
    return () => c.abort();
  }, [load]);
  /* Waiting for "Start" in the Telegram bot: look again until it lands, for
     two minutes. After that the button is still there to try again. */
  useEffect(() => {
    if (!s?.telegramPending) return undefined;
    let left = 30;
    const id = setInterval(() => { left -= 1; if (left < 0) clearInterval(id); else void load(); }, 4000);
    return () => clearInterval(id);
  }, [s?.telegramPending, load]);

  const tgOn = Boolean(s?.telegramConnected);
  const emOn = Boolean(s?.emailNotificationsEnabled);
  const email = s?.notificationEmail || user?.email || '';

  const connectTg = async () => {
    try {
      const link = await openLater(() => createTelegramBindingLink({ accessToken }));
      if (link) { toast.success('Opening Telegram', 'Press Start in the bot to finish.'); await load(); }
    } catch (e) { toast.error('Could not open Telegram', e?.message || 'Try again.'); }
  };
  const flipEmail = async () => {
    if (busy || !s) return; // not before we know whether it is on
    setBusy(true);
    try { const r = await updateNotificationSettings({ accessToken, emailNotificationsEnabled: !emOn }); if (r) setS(r); }
    catch (e) { toast.error('Could not save', e?.message || 'Try again.'); }
    finally { setBusy(false); }
  };
  /* The step never blocks: a failed refresh must not strand them here. */
  const done = async () => {
    if (leaving) return;
    setLeaving(true);
    try { await refresh?.(); } catch { /* the dashboard reads it again */ }
    setLeaving(false);
    onContinue?.();
  };

  const any = waOn || tgOn || emOn;

  return (
    <div data-setup-alerts="1">
      <section style={sx('border:1px solid var(--line);border-radius:18px;background:var(--surface);box-shadow:var(--shadow-card);overflow:hidden')}>
        {/* Renders nothing until the WhatsApp service says it is set up. */}
        <WhatsappCard accessToken={accessToken} savedPhone={s?.phone ?? null} onConnected={() => setWaOn(true)} />

        <div style={sx(ROW, { borderBottom: '1px solid var(--line)' })}>
          <span style={sx(ICON_WRAP, { color: 'var(--blue)' })}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 4L3 11l6 2.4L19 7l-7.5 8.2.6 5.3 3-3.9" /></svg>
          </span>
          <div style={sx('flex:1;min-width:150px')}>
            <div style={sx('display:flex;align-items:center;gap:9px;flex-wrap:wrap')}>
              <span style={sx('font-size:14px;font-weight:600')}>Telegram</span>
              {s && <StatusLabel tone={tgOn ? 'on' : s.telegramPending ? 'wait' : 'off'}>{tgOn ? 'Connected' : s.telegramPending ? 'Waiting for Start' : 'Off'}</StatusLabel>}
            </div>
            <p style={sx('margin:4px 0 0;font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>{tgOn ? 'Alerts go to your Telegram chat.' : 'Opens our bot. Press Start there and you are done.'}</p>
          </div>
          {!tgOn && (
            <button type="button" onClick={connectTg} style={sx('flex:none;padding:9px 14px;border:1px solid var(--ink);border-radius:9px;background:var(--ink);color:var(--surface);font-size:12.5px;font-weight:700;cursor:pointer')}>
              {s?.telegramPending ? 'Open Telegram again' : 'Connect Telegram'}
            </button>
          )}
        </div>

        <div style={sx(ROW)}>
          <span style={sx(ICON_WRAP, { color: 'var(--ink-2)' })}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18v12H3z" /><path d="M3 7l9 6 9-6" /></svg>
          </span>
          <div style={sx('flex:1;min-width:150px')}>
            <div style={sx('display:flex;align-items:center;gap:9px;flex-wrap:wrap')}>
              <span style={sx('font-size:14px;font-weight:600')}>Email</span>
              {s && <StatusLabel tone={emOn ? 'on' : 'off'}>{emOn ? 'On' : 'Off'}</StatusLabel>}
            </div>
            <p style={sx('margin:4px 0 0;font-size:12.5px;line-height:1.5;color:var(--ink-2);overflow-wrap:anywhere')}>{email ? `Sent to ${email}.` : 'Sent to your sign-in email.'} Slower than the other two.</p>
          </div>
          <Switch on={emOn} label="Email alerts" busy={busy} disabled={!s} onChange={flipEmail} />
        </div>
      </section>

      {s && !any && (
        <p role="status" style={sx('margin:12px 2px 0;font-size:12.5px;line-height:1.5;color:var(--amber)')}>
          Nothing is on yet. The guard still acts, but it cannot tell you when it does.
        </p>
      )}

      <div className="srs-foot" style={sx('margin-top:16px')}>
        <div className="srs-btns">
          <button type="button" onClick={done} disabled={leaving} className="rvc-cta srs-save" style={sx('min-height:48px;padding:12px 22px;border:0;border-radius:13px;background:var(--mint-solid);color:var(--on-mint);font-size:15px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px')}>
            {next === 'plan' ? 'Continue to choose a plan' : 'Finish setup'}
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}
