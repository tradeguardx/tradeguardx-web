import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useSEO } from '../hooks/useSEO';

// Formspree form IDs are public (they ship in the page anyway), so the ID lives
// here rather than in a Vercel env var: the old env-var form (meevjevz) was
// deleted on Formspree's side and the page failed until someone noticed.
const FORM_ID = 'mpqvzpkq';

const CHANNELS = [
  { value: 'youtube', label: 'YouTube' },
  { value: 'twitter', label: 'X / Twitter' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'discord', label: 'Discord / Telegram' },
  { value: 'newsletter', label: 'Newsletter / Blog' },
  { value: 'other', label: 'Other' },
];

const PERKS = [
  'Free access to TradeGuardX',
  'A chance to become an official partner',
  'Your own code and link',
  'Early access to new features',
  'Earn with us',
]

const APPLY_VENUES = [
  { name: 'Delta Exchange', logo: '/brokers/delta-exchange.svg' },
  { name: 'Shark Exchange', logo: 'https://tradeguardx.com/media/2026/12/venue-shark-icon-2b9739c2.png', fill: true },
  { name: 'Exness', logo: 'https://tradeguardx.com/media/2026/12/venue-exness-icon-cfe52cbb.png', fill: true },
  { name: 'MetaTrader\u00a05', logo: '/brokers/metatrader.png' },
];

function YouTubeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <rect x="1.5" y="5" width="21" height="14" rx="4" fill="#FF0000" />
      <path d="M10 9l5 3-5 3z" fill="#fff" />
    </svg>
  );
}

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <circle cx="12" cy="12" r="10.5" fill="#229ED9" />
      <path d="M6.2 11.7l9.9-3.9c.5-.2.9.1.8.8l-1.7 8c-.1.6-.5.7-1 .4l-2.6-1.9-1.3 1.2c-.1.1-.3.3-.6.3l.2-2.7 4.8-4.4c.2-.2 0-.3-.3-.1l-6 3.8-2.6-.8c-.5-.2-.6-.5.4-.7z" fill="#fff" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <defs>
        <linearGradient id="tgx-ig" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#FEDA75" />
          <stop offset="0.35" stopColor="#FA7E1E" />
          <stop offset="0.65" stopColor="#D62976" />
          <stop offset="1" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#tgx-ig)" />
      <circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="17.3" cy="6.7" r="1.2" fill="#fff" />
    </svg>
  );
}

const APPLY_CHANNELS = [
  { name: 'YouTube', icon: <YouTubeIcon /> },
  { name: 'Telegram', icon: <TelegramIcon /> },
  { name: 'Instagram', icon: <InstagramIcon /> },
];

function CriteriaCard({ n, title, children }) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl p-5 sm:p-6"
      style={{
        border: '1px solid rgba(0,160,128,0.22)',
        background: 'linear-gradient(160deg, rgba(0,184,148,0.08) 0%, rgba(255,255,255,1) 55%)',
        boxShadow: '0 1px 2px rgba(10,17,32,.04), 0 10px 28px -20px rgba(0,117,95,.35)',
      }}
    >
      <div className="flex items-center gap-3">
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold"
          style={{ background: 'linear-gradient(135deg, #00d4aa 0%, #10b981 100%)', color: '#07090f' }}
        >
          {n}
        </span>
        <h3 className="font-display text-base font-bold text-white">{title}</h3>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function WhoCanApply() {
  return (
    <section className="mt-8" aria-labelledby="who-can-apply">
      <p id="who-can-apply" className="text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: '#00755f' }}>
        Who can apply
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <CriteriaCard n="1" title="You trade on one of these">
          <ul className="grid grid-cols-2 gap-2">
            {APPLY_VENUES.map((v) => (
              <li
                key={v.name}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5"
                style={{ border: '1px solid rgba(10,17,32,0.08)', backgroundColor: '#ffffff' }}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg"
                  style={{ border: '1px solid rgba(10,17,32,0.06)', backgroundColor: '#f6f7f9' }}
                >
                  <img
                    src={v.logo}
                    alt=""
                    loading="lazy"
                    className={v.fill ? 'h-full w-full object-cover' : 'h-5 w-5 object-contain'}
                  />
                </span>
                <span className="text-[13px] font-semibold leading-tight text-white">{v.name}</span>
              </li>
            ))}
          </ul>
        </CriteriaCard>

        <CriteriaCard n="2" title="You create for traders">
          <div className="flex items-end gap-3">
            <span className="font-display text-5xl font-bold leading-none tracking-tight" style={{ color: '#00755f' }}>
              100+
            </span>
            <span className="pb-1 text-sm leading-snug text-slate-400">
              subscribers or followers
              <br />
              on any one of these
            </span>
          </div>
          <ul className="mt-4 flex flex-wrap gap-2">
            {APPLY_CHANNELS.map(({ name, icon }) => (
              <li
                key={name}
                className="flex items-center gap-2 rounded-full py-1.5 pl-2 pr-3.5"
                style={{ border: '1px solid rgba(10,17,32,0.08)', backgroundColor: '#ffffff' }}
              >
                {icon}
                <span className="text-[13px] font-semibold text-white">{name}</span>
              </li>
            ))}
          </ul>
        </CriteriaCard>
      </div>
    </section>
  );
}

function Check() {
  return (
    <span
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
      style={{ backgroundColor: 'rgba(0,184,148,0.14)' }}
      aria-hidden
    >
      <svg className="h-3 w-3" fill="none" stroke="#00755f" strokeWidth={3} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5l4.5 4.5L19 7" />
      </svg>
    </span>
  );
}

export default function PartnerApplyPage() {
  useSEO({
    title: 'TradeGuardX for creators: free access for the top 50',
    rawTitle: true,
    description:
      'We are picking 50 trading creators to get TradeGuardX free and a chance to become an official partner. Apply in two minutes.',
    url: 'https://tradeguardx.com/partner-with-us',
  });

  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(event) {
    event.preventDefault();
    setError('');

    if (!FORM_ID) {
      setError(
        'Application form is not configured yet. Please email partners@tradeguardx.com directly.',
      );
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);

    setSubmitting(true);
    try {
      const res = await fetch(`https://formspree.io/f/${FORM_ID}`, {
        method: 'POST',
        body: formData,
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        setSuccess(true);
        form.reset();
      } else {
        let message = `Submission failed (status ${res.status})`;
        try {
          const data = await res.json();
          if (data?.errors?.[0]?.message) message = data.errors[0].message;
          else if (data?.error) message = data.error;
        } catch { /* ignore */ }
        setError(message);
      }
    } catch (err) {
      setError(err?.message || 'Could not reach the application service. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden" style={{ backgroundColor: '#ffffff' }}>
      {/* Ambient background — same vibe as PricingPage */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      </div>

      <div className="relative mx-auto max-w-5xl px-6 pb-20 pt-28">
        {/* Hero */}
        <motion.header
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="mb-10 max-w-4xl"
        >
          <div
            className="mb-6 inline-flex items-center gap-2 rounded-full border px-4 py-1.5"
            style={{ borderColor: 'rgba(0,160,128,0.36)', backgroundColor: 'rgba(0,184,148,0.10)' }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            <span className="text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: '#00755f' }}>
              Partner program
            </span>
          </div>
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight text-white md:text-5xl lg:text-[3.5rem]">
            Top 50 creators get free access to TradeGuardX.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-400 md:text-lg">
            We're picking 50 trading creators. Each one gets TradeGuardX free and a
            chance to become an official TradeGuardX partner.
          </p>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-3">
            {PERKS.map((perk) => (
              <li key={perk} className="flex items-center gap-2 text-sm font-semibold text-white">
                <Check />
                {perk}
              </li>
            ))}
            <li className="flex items-center text-sm font-semibold" style={{ color: '#00755f' }}>
              and many more perks
            </li>
          </ul>
          <WhoCanApply />
        </motion.header>

        {/* Form */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.5 }}
          id="apply"
          className="scroll-mt-24 overflow-hidden rounded-3xl p-[1px]"
          style={{
            background: 'rgba(10,17,32,0.09)',
          }}
        >
          <div className="rounded-[calc(1.5rem-1px)] p-8 sm:p-10" style={{ backgroundColor: '#ffffff', boxShadow: '0 1px 2px rgba(10,17,32,.04), 0 12px 32px -18px rgba(10,17,32,.14)' }}>
            {success ? (
              <SuccessState onReset={() => setSuccess(false)} />
            ) : (
              <>
                <h2 className="font-display text-2xl font-bold text-white md:text-3xl">
                  Apply now
                </h2>
                <p className="mt-2 max-w-xl text-sm text-slate-400">
                  Takes two minutes. We reply within 3 business days. Required fields are marked with <span className="text-[#00755f]">*</span>.
                </p>

                <form onSubmit={onSubmit} className="mt-8 grid gap-5">
                  <Field label="Your name" name="full_name" required>
                    <input
                      name="full_name"
                      type="text"
                      required
                      placeholder="Alice Trader"
                      autoComplete="name"
                      className="w-full rounded-xl border border-white/[0.17] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder-slate-500 transition focus:border-accent/40 focus:bg-white/[0.04] focus:outline-none"
                    />
                  </Field>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Email" name="email" required>
                      <input
                        name="email"
                        type="email"
                        required
                        placeholder="alice@example.com"
                        autoComplete="email"
                        className="w-full rounded-xl border border-white/[0.17] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder-slate-500 transition focus:border-accent/40 focus:bg-white/[0.04] focus:outline-none"
                      />
                    </Field>
                    <Field label="Phone (WhatsApp)" name="phone" required>
                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        required
                        inputMode="tel"
                        pattern="\+?[0-9 ]{7,20}"
                        title="Phone number with country code, e.g. +91 98765 43210"
                        placeholder="+91 98765 43210"
                        autoComplete="tel"
                        className="w-full rounded-xl border border-white/[0.17] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder-slate-500 transition focus:border-accent/40 focus:bg-white/[0.04] focus:outline-none"
                      />
                    </Field>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Primary channel" name="primary_channel" required>
                      <select
                        name="primary_channel"
                        required
                        defaultValue=""
                        className="w-full rounded-xl border border-white/[0.17] bg-white/[0.03] px-4 py-3 text-sm text-white transition focus:border-accent/40 focus:bg-white/[0.04] focus:outline-none"
                      >
                        <option value="" disabled>Select…</option>
                        {CHANNELS.map((c) => (
                          <option key={c.value} value={c.value}>{c.label}</option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Audience size (estimate)" name="audience_size">
                      <input
                        name="audience_size"
                        type="text"
                        placeholder="e.g. 25k subs, 10k newsletter"
                        className="w-full rounded-xl border border-white/[0.17] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder-slate-500 transition focus:border-accent/40 focus:bg-white/[0.04] focus:outline-none"
                      />
                    </Field>
                  </div>

                  <Field label="Channel URL" name="channel_url" required>
                    <input
                      name="channel_url"
                      type="url"
                      required
                      placeholder="https://youtube.com/@yourchannel"
                      className="w-full rounded-xl border border-white/[0.17] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder-slate-500 transition focus:border-accent/40 focus:bg-white/[0.04] focus:outline-none"
                    />
                  </Field>

                  <Field label="What do you cover?" name="content_type" required>
                    <input
                      name="content_type"
                      type="text"
                      required
                      placeholder="e.g. crypto futures, risk management, trading education…"
                      className="w-full rounded-xl border border-white/[0.17] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder-slate-500 transition focus:border-accent/40 focus:bg-white/[0.04] focus:outline-none"
                    />
                  </Field>

                  <Field label="Why TradeGuardX is a fit for your audience" name="motivation" required>
                    <textarea
                      name="motivation"
                      required
                      rows={4}
                      placeholder="Tell us a bit about how this lines up with what your audience needs."
                      className="w-full resize-y rounded-xl border border-white/[0.17] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder-slate-500 transition focus:border-accent/40 focus:bg-white/[0.04] focus:outline-none"
                    />
                  </Field>

                  <Field label="Code for your audience (optional)" name="requested_coupon_code" hint="3–16 characters, letters and numbers only.">
                    <input
                      name="requested_coupon_code"
                      type="text"
                      pattern="[A-Za-z0-9]{3,16}"
                      placeholder="e.g. ALICE10"
                      className="w-full rounded-xl border border-white/[0.17] bg-white/[0.03] px-4 py-3 text-sm uppercase tracking-wider text-white placeholder-slate-500 transition focus:border-accent/40 focus:bg-white/[0.04] focus:outline-none"
                    />
                  </Field>

                  {/* Honeypot — Formspree drops submissions where this is filled */}
                  <input type="text" name="_gotcha" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

                  {error && (
                    <p
                      className="rounded-xl border px-4 py-3 text-sm"
                      style={{
                        borderColor: 'rgba(217,45,32,0.25)',
                        backgroundColor: 'rgba(217,45,32,0.08)',
                        color: '#b8271f',
                      }}
                    >
                      {error}
                    </p>
                  )}

                  <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold transition-all disabled:opacity-60"
                      style={{
                        background: 'linear-gradient(135deg, #00d4aa 0%, #10b981 100%)',
                        color: '#07090f',
                        boxShadow: '0 4px 20px rgba(0,160,128,0.36)',
                      }}
                    >
                      {submitting ? 'Submitting…' : 'Submit application'}
                      {!submitting && (
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                        </svg>
                      )}
                    </button>
                    <p className="text-xs text-slate-500">
                      Already a partner? <Link to="/influencer/overview" className="text-[#00755f] hover:underline">Sign in →</Link>
                    </p>
                  </div>
                </form>
              </>
            )}
          </div>
        </motion.section>
      </div>
    </div>
  );
}

function Field({ label, name, required, hint, children }) {
  return (
    <div>
      <label htmlFor={name} className="mb-2 block text-xs font-bold uppercase tracking-[0.12em] text-slate-300">
        {label}
        {required && <span className="ml-1 text-[#00755f]">*</span>}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function SuccessState({ onReset }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center text-center py-8"
    >
      <motion.div
        initial={{ scale: 0.4 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 280, damping: 16 }}
        className="flex h-14 w-14 items-center justify-center rounded-full"
        style={{
          background: 'linear-gradient(135deg, #00d4aa 0%, #10b981 100%)',
        }}
      >
        <svg className="h-6 w-6" fill="none" stroke="#07090f" strokeWidth={3} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5l4.5 4.5L19 7" />
        </svg>
      </motion.div>
      <h2 className="mt-6 font-display text-2xl font-bold text-white md:text-3xl">
        Application received
      </h2>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
        Thanks — we'll review and reply within 3 business days. If you don't hear back,
        check your spam folder, then email{' '}
        <a href="mailto:partners@tradeguardx.com" className="text-[#00755f] hover:underline">
          partners@tradeguardx.com
        </a>
        .
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-white/[0.15] hover:text-white"
        >
          Back to home
        </Link>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-white/[0.15] hover:text-white"
        >
          Submit another
        </button>
      </div>
    </motion.div>
  );
}
