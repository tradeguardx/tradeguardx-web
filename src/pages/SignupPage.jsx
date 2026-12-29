import { useState, useMemo, useEffect } from 'react';
import { useSEO } from '../hooks/useSEO';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import AppLoader from '../components/common/AppLoader';
import AuthSplit from '../components/auth/AuthSplit';
import { useToast } from '../components/common/ToastProvider';
import { setPendingCheckoutPlan, normalizePlanSlugForMatch } from '../lib/checkoutIntent';
import PasswordField from '../components/common/PasswordField';
import { pwStrength, validatePassword, MIN_PASSWORD_LENGTH } from '../lib/password';

const planMeta = {
  proplus: { label: 'Pro+', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/25' },
  pro:     { label: 'Pro',  cls: 'bg-accent/15 text-[#00755f] border-accent/25' },
  free:    { label: 'Free', cls: 'bg-slate-500/15 text-slate-300 border-slate-500/25' },
};

export default function SignupPage() {
  useSEO({
    title: 'Sign Up',
    description: 'Create your TradeGuardX account. Try everything free for up to 3 days, with no card, or start Pro straight away.',
    url: 'https://tradeguardx.com/signup',
  });
  const [searchParams] = useSearchParams();
  const rawPlan = searchParams.get('plan') || 'free';
  const plan = rawPlan === 'free' ? 'free' : normalizePlanSlugForMatch(rawPlan);
  // The interval card they clicked on /pricing, so checkout opens on it.
  const interval = searchParams.get('interval') || 'monthly';
  const pm = planMeta[plan] || planMeta.free;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pwError, setPwError] = useState(null);
  const [focused, setFocused] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { signup, loginWithGoogle, session } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const str = useMemo(() => pwStrength(password), [password]);

  useEffect(() => {
    if (session?.access_token) {
      navigate('/dashboard', { replace: true });
    }
  }, [session?.access_token, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    // No confirm field: the eye toggle lets people check what they typed, and
    // a second box cost every signup a field to protect the few who mistype.
    const problem = validatePassword(password);
    if (problem) {
      setPwError(problem);
      return;
    }
    setPwError(null);
    setIsSubmitting(true);
    try {
      const result = await signup(email, password, name.trim());
      if (result?.requiresEmailConfirmation) {
        // No session exists yet, so the dashboard is unreachable. Land them on a
        // page that says exactly that and can re-send the email — bouncing to
        // /login just showed a form their brand-new credentials would fail.
        navigate('/verify-email', { replace: true, state: { email } });
      } else {
        if (plan !== 'free') {
          setPendingCheckoutPlan(plan, interval);
          toast.success('Account created', 'Continue to secure checkout for your plan.');
          navigate('/pricing', { replace: true });
          return;
        }
        toast.success('Account created', 'Your trading protection workspace is ready.');
        // welcome=1 triggers a one-shot celebration on first dashboard load.
        navigate('/dashboard?welcome=1', { replace: true });
      }
    } catch (error) {
      toast.error('Signup failed', error?.message || 'Please verify your details and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setIsSubmitting(true);
    try {
      if (plan !== 'free') {
        setPendingCheckoutPlan(plan, interval);
      }
      await loginWithGoogle(plan !== 'free' ? '/pricing' : '/dashboard?welcome=1');
      toast.info(
        'Redirecting to Google',
        plan !== 'free' ? 'After Google, you will continue to checkout on Pricing.' : 'Complete sign-up and you will return to the dashboard.',
      );
      window.setTimeout(() => setIsSubmitting(false), 3000);
    } catch (error) {
      toast.error('Google sign-up failed', error?.message || 'Please try again in a moment.');
      setIsSubmitting(false);
      return;
    }
  };

  const ring = (f) => focused === f
    ? 'border-accent/40 bg-surface-800/80 ring-1 ring-accent/20'
    : 'border-surface-700/60 bg-surface-800/50 hover:border-surface-600/60';

  return (
    <AuthSplit>
      {isSubmitting && <AppLoader />}
      {/* bg */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none lg:hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[700px] rounded-full bg-accent/[0.07] blur-[160px]" />
        <div className="absolute bottom-0 left-0 w-[500px] h-[500px] rounded-full bg-purple-500/[0.04] blur-[140px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative w-full max-w-[440px]"
      >
        <div className="mb-9">
          <h1 className="font-display text-[34px] font-bold tracking-[-0.02em] text-white mb-2">Create your account</h1>
          <p className="text-slate-400 text-[16px]">Try everything free for up to 3 days, or start Pro.</p>
          {/* Said here, before the account exists, so the plan step in setup
              is something they were told about rather than a surprise. The
              free day is started there, not at signup (owner, 8 Dec 2026). */}
          <p className="text-slate-500 text-[13px] mt-1.5">The free trial starts when you connect your account · no card needed</p>
          {plan !== 'free' && (
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold border mt-3 ${pm.cls}`}>
              {pm.label} plan
            </span>
          )}
        </div>

        {/* Card */}
        <div>
          {/* Google */}
          <button
            type="button"
            onClick={handleGoogle}
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-3 h-[54px] rounded-2xl border border-surface-700/60 bg-surface-800/50 hover:bg-surface-800 hover:border-surface-600/60 transition-all text-[14px] text-slate-200 font-medium"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 001 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Continue with Google
          </button>

          {/* Divider */}
          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px bg-surface-700/50" />
            <span className="text-xs text-slate-600 font-medium">OR</span>
            <div className="flex-1 h-px bg-surface-700/50" />
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* The name is what the dashboard, the emails and support call
                you. Google sign-ups bring theirs; this is the email path's. */}
            <div>
              <label htmlFor="signup-name" className="block text-[14px] font-medium text-slate-300 mb-2">Full name</label>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onFocus={() => setFocused('name')}
                onBlur={() => setFocused(null)}
                placeholder="Your name"
                className={`w-full h-[54px] px-5 rounded-2xl border text-white text-[14px] placeholder-slate-600 focus:outline-none transition-all ${ring('name')}`}
              />
            </div>

            <div>
              <label className="block text-[14px] font-medium text-slate-300 mb-2">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onFocus={() => setFocused('email')}
                onBlur={() => setFocused(null)}
                required
                placeholder="you@example.com"
                className={`w-full h-[54px] px-5 rounded-2xl border text-white text-[14px] placeholder-slate-600 focus:outline-none transition-all ${ring('email')}`}
              />
            </div>

            <div>
              <PasswordField
                id="signup-password"
                label="Password"
                value={password}
                onChange={(v) => { setPassword(v); if (pwError) setPwError(null); }}
                autoComplete="new-password"
                size="lg"
                placeholder={`Min ${MIN_PASSWORD_LENGTH} characters`}
                error={pwError}
              />

              {/* Strength meter */}
              {password.length > 0 && (
                <div className="flex items-center gap-2.5 mt-2.5">
                  <div className="flex gap-1 flex-1">
                    {[1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className={`h-1 flex-1 rounded-full transition-all duration-300 ${i <= str.n ? str.cls : 'bg-surface-700/60'}`}
                      />
                    ))}
                  </div>
                  <span className={`text-[11px] font-medium ${str.text}`}>{str.label}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-[54px] rounded-2xl bg-accent text-[15px] text-surface-950 font-semibold text-[14px] hover:bg-accent-hover transition-all shadow-lg shadow-accent/20 hover:shadow-accent/30 mt-1"
            >
              Create my account
            </button>

            <p className="text-[12px] text-slate-500 leading-relaxed pt-1">
              By signing up you agree to our{' '}
              <Link to="/terms" className="text-slate-500 hover:text-slate-400 underline underline-offset-2">Terms</Link>
              {' '}&{' '}
              <Link to="/privacy" className="text-slate-500 hover:text-slate-400 underline underline-offset-2">Privacy Policy</Link>.
            </p>
          </form>
        </div>

        {/* Footer */}
        <p className="text-slate-500 text-[14px] mt-7">
          Already have an account?{' '}
          <Link to="/login" className="text-[#00755f] hover:text-[#005c4b] font-medium transition-colors">Sign in</Link>
        </p>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-8">
          {['Trade-only API key', 'No withdrawal access', 'Up to 3 days free, no card'].map((t) => (
            <span key={t} className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-slate-600">
              <span className="w-1 h-1 rounded-full bg-accent/50" />
              {t}
            </span>
          ))}
        </div>
      </motion.div>
    </AuthSplit>
  );
}
