import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSEO } from '../hooks/useSEO';
import { confirmRazorpayCheckout, fetchRazorpayCheckout } from '../api/paymentsApi';
import { formatMoney } from '../lib/priceBands';
import { loadRazorpay } from '../lib/razorpay';
import { getUserZone } from '../lib/userZone';

/**
 * Where every Razorpay payment happens (/checkout/pay#<signed link>).
 *
 * Razorpay opens over a page of ours instead of having one of its own, so the
 * server sends buyers here the way it sends them to Dodo: one link, and none
 * of the buttons that lead to it know which provider it is. The link says what
 * is being paid; nothing here needs a login.
 */

const EVERY = { monthly: 'every month', quarterly: 'every 3 months', yearly: 'every year' };
const NAME = { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };
const dateOf = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: getUserZone() });

export default function CheckoutPayPage() {
  const { hash } = useLocation();
  const token = hash.slice(1);
  /* loading → ready ⇄ open → confirming (leaves the page), or closed with `error` */
  const [step, setStep] = useState('loading');
  const [deal, setDeal] = useState(null);
  const [error, setError] = useState(null);
  const opened = useRef(false);

  useSEO({ title: 'Pay', url: 'https://tradeguardx.com/checkout/pay', noindex: true });

  useEffect(() => {
    let live = true;
    fetchRazorpayCheckout({ token })
      .then((d) => {
        if (!live) return;
        // Back button after paying: the plan page has the answer, not a second bill.
        if (!d.payable) { window.location.replace(d.success); return; }
        setDeal(d);
        setStep('ready');
      })
      .catch((e) => { if (live) { setError(e?.message || 'This payment link did not open.'); setStep('closed'); } });
    return () => { live = false; };
  }, [token]);

  const confirm = useCallback(async (paid) => {
    setStep('confirming');
    try {
      const r = await confirmRazorpayCheckout({ token, paymentId: paid.razorpay_payment_id, signature: paid.razorpay_signature });
      window.location.replace(r.next);
    } catch (e) {
      if (e?.status === 400) { setError(e.message); setStep('closed'); return; }
      // They have paid. The plan switches on by itself; the plan page waits for it.
      window.location.replace(deal.success);
    }
  }, [token, deal]);

  const pay = useCallback(async () => {
    setError(null);
    setStep('open');
    try {
      const Razorpay = await loadRazorpay();
      const rzp = new Razorpay({
        key: deal.keyId,
        subscription_id: deal.subscriptionId,
        ...(deal.mode === 'card' ? { subscription_card_change: true } : {}),
        name: 'TradeGuardX',
        description: `${deal.plan === 'mt' ? 'MetaTrader' : 'Pro'} · ${NAME[deal.interval]}`,
        ...(deal.email ? { prefill: { email: deal.email } } : {}),
        theme: { color: '#00755F' },
        handler: confirm,
        modal: { ondismiss: () => setStep('ready') },
      });
      rzp.open();
    } catch (e) {
      setError(e?.message || 'The payment window did not open. Try again.');
      setStep('ready');
    }
  }, [deal, confirm]);

  // Straight into Razorpay: they already pressed the button that says pay.
  useEffect(() => {
    if (step !== 'ready' || opened.current) return;
    opened.current = true;
    pay();
  }, [step, pay]);

  const price = deal ? formatMoney(deal.amount, 'INR') : null;
  const busy = step === 'open' || step === 'confirming';

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-950 px-4 py-10 text-white">
      <div className="w-full max-w-sm">
        <p className="text-sm font-semibold text-slate-500">TradeGuardX</p>
        {step === 'loading' && <p role="status" className="mt-3 text-lg font-semibold">Opening secure payment…</p>}
        {step === 'confirming' && <p role="status" className="mt-3 text-lg font-semibold">Confirming your payment…</p>}

        {deal && step !== 'confirming' && step !== 'closed' && (
          <>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight">{deal.plan === 'mt' ? 'MetaTrader' : 'Pro'} · {NAME[deal.interval]}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-slate-400">
              {deal.mode === 'card'
                ? `Your last payment of ${price} did not go through. Pay with a new card to switch your guard back on.`
                : deal.firstChargeAt
                  ? `Approve AutoPay now. The first ${price} is taken on ${dateOf(deal.firstChargeAt)}, then ${EVERY[deal.interval]}.`
                  : `${price} today, then ${EVERY[deal.interval]}. Cancel any time.`}
            </p>
            {deal.firstChargeAt && (
              <p className="mt-2 text-sm text-slate-500">Your bank may take a small amount to check the payment method. It is refunded.</p>
            )}
            <button type="button" onClick={pay} disabled={busy} className="mt-6 min-h-[48px] w-full rounded-xl bg-[#00755F] px-5 text-[15px] font-bold text-[#fff] disabled:opacity-60">
              {busy ? 'Payment window open…' : deal.firstChargeAt ? 'Approve AutoPay' : `Pay ${price}`}
            </button>
            <a href={deal.cancel} className="mt-3 flex min-h-[44px] items-center justify-center text-sm font-semibold text-slate-400 hover:text-white">Go back</a>
          </>
        )}

        {error && <p role="alert" className="mt-4 text-sm leading-relaxed text-red-300">{error}</p>}
        {step === 'closed' && (
          <a href="/dashboard/billing" className="mt-6 flex min-h-[48px] items-center justify-center rounded-xl bg-[#00755F] px-5 text-[15px] font-bold text-[#fff]">Go to Plan &amp; billing</a>
        )}
      </div>
    </main>
  );
}
