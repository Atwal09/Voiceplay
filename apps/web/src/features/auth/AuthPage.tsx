import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Mail, Phone, KeyRound, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, OtpInput, Field } from '@/components/ui/Input';
import { CharacterPortrait } from '@/components/three/character/AnimatedCharacter';
import { Logo } from '@/features/splash/Splash';
import { AmbientBackground } from '@/components/layout/AmbientBackground';
import { useAuthStore, type SessionPayload } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { post, ApiError } from '@/lib/api';
import { sfx } from '@/lib/audio';
import { facebookSignIn, googleSignIn, SocialError } from '@/lib/social';
import { DIAL_CODES } from '@/lib/countries';
import { cn } from '@/lib/utils';

type Mode = 'choose' | 'email' | 'phone' | 'forgot';
type EmailTab = 'signin' | 'signup';
type EmailField = 'email' | 'password' | 'confirm';
type EmailFieldErrors = Partial<Record<EmailField, string>>;

type ValidationIssue = { path: string; message: string };

function isValidationIssue(value: unknown): value is ValidationIssue {
  return typeof value === 'object' && value !== null &&
    'path' in value && typeof value.path === 'string' &&
    'message' in value && typeof value.message === 'string';
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.1 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.3 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.4 28.7A14.5 14.5 0 0 1 9.6 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.8-6.1z" />
      <path fill="#34A853" d="M24 48c6.1 0 11.2-2 15-5.5l-7.5-5.8c-2.1 1.4-4.7 2.3-7.5 2.3-6.3 0-11.7-3.8-13.6-9.3l-7.8 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="#1877F2">
      <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07c0 6.02 4.39 11.02 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.7 4.53-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.09 24 18.09 24 12.07z" />
    </svg>
  );
}

export default function AuthPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const toast = useAppStore((s) => s.toast);
  const lang = useAppStore((s) => s.lang);
  const reduce = useAppStore((s) => s.reducedMotion);
  const [mode, setMode] = useState<Mode>('choose');
  const [tab, setTab] = useState<EmailTab>('signin');
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<EmailFieldErrors>({});

  const finish = (data: SessionPayload & { isNew?: boolean; verification?: { devCode?: string } }) => {
    sfx.success();
    setSession({ user: data.user, accessToken: data.accessToken, refreshToken: data.refreshToken });
    if (!data.user.profileCompleted) navigate('/setup', { replace: true });
    else if (!data.user.onboardingCompleted) navigate('/tutorial', { replace: true });
    else navigate('/app', { replace: true });
  };

  const fail = (e: unknown) => {
    const err = e instanceof ApiError ? e : null;
    if (mode === 'email' && err?.code === 'email_taken') {
      setFieldErrors({ email: t('auth.emailExists') });
      setError(null);
      sfx.error();
      return;
    }
    if (mode === 'email' && err?.code === 'validation_error' && Array.isArray(err.details)) {
      const next: EmailFieldErrors = {};
      for (const issue of err.details.filter(isValidationIssue)) {
        if (issue.path !== 'email' && issue.path !== 'password' && issue.path !== 'confirm') continue;
        let message = issue.message;
        if (issue.path === 'email') message = t('auth.invalidEmail');
        if (issue.path === 'password') {
          if (issue.message.includes('at least 8 characters')) message = t('auth.passwordTooShort');
          else if (issue.message.includes('at most 15 characters') || issue.message.includes('too long')) message = t('auth.passwordTooLong');
          else if (issue.message.includes('contain a letter')) message = t('auth.passwordNeedsLetter');
        }
        next[issue.path] = next[issue.path] ? `${next[issue.path]}; ${message}` : message;
      }
      if (Object.keys(next).length > 0) {
        setFieldErrors(next);
        setError(null);
        sfx.error();
        return;
      }
    }
    const key = err?.code === 'invalid_credentials' ? 'auth.invalidCredentials' : err?.code === 'email_taken' ? 'auth.emailExists' : err?.code === 'otp_expired' ? 'auth.enterCode' : null;
    setError(key ? t(key) : err?.message ?? t('errors.unknown'));
    sfx.error();
  };

  /* ------------------------------- email ------------------------------ */
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const submitEmail = async () => {
    setError(null);
    const next: EmailFieldErrors = {};
    if (!email.trim()) next.email = t('auth.emailRequired');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t('auth.invalidEmail');
    if (!password) next.password = t('auth.passwordRequired');
    if (tab === 'signup') {
      const passwordErrors: string[] = [];
      if (password.length > 0 && password.length < 8) passwordErrors.push(t('auth.passwordTooShort'));
      if (password.length > 15) passwordErrors.push(t('auth.passwordTooLong'));
      if (password.length > 0 && !/[a-zA-Z]/.test(password)) passwordErrors.push(t('auth.passwordNeedsLetter'));
      if (passwordErrors.length > 0) next.password = passwordErrors.join('; ');
      if (!confirm) next.confirm = t('auth.confirmPasswordRequired');
      else if (password !== confirm) next.confirm = t('auth.passwordsDiffer');
    }
    if (Object.keys(next).length > 0) {
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    setLoading('email');
    try {
      const data = await post<any>(tab === 'signup' ? '/auth/register' : '/auth/login', { email, password }, { noAuth: true });
      if (tab === 'signup' && data.verification?.devCode) {
        toast({ kind: 'info', title: t('auth.devCode', { code: data.verification.devCode }), duration: 12000, icon: '🔑' });
      }
      finish(data);
    } catch (e) {
      fail(e);
    } finally {
      setLoading(null);
    }
  };

  /* ------------------------------- phone ------------------------------ */
  const [country, setCountry] = useState(DIAL_CODES[0]);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  useEffect(() => {
    if (!resendIn) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);
  const fullPhone = `+${country.dial}${phone.replace(/\D/g, '')}`;

  const sendCode = async () => {
    setError(null);
    if (phone.replace(/\D/g, '').length < 7) return setError(t('errors.validation'));
    setLoading('send');
    try {
      const res = await post<any>('/auth/otp/request', { phone: fullPhone }, { noAuth: true });
      setResendIn(res.resendAfter ?? 60);
      setCodeSent(true);
      sfx.success();
      if (res.devCode) toast({ kind: 'info', title: t('auth.devCode', { code: res.devCode }), duration: 15000, icon: '🔑' });
    } catch (e) {
      const err = e as ApiError;
      if (err.code === 'otp_cooldown') {
        setResendIn((err.details as { retryAfter?: number })?.retryAfter ?? 30);
        setCodeSent(true);
      } else fail(e);
    } finally {
      setLoading(null);
    }
  };

  useEffect(() => {
    if (code.length === 6 && !loading) void verifyCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const verifyCode = async () => {
    setLoading('verify');
    try {
      const data = await post<any>('/auth/otp/verify', { phone: fullPhone, code }, { noAuth: true });
      finish(data);
    } catch (e) {
      setCode('');
      fail(e);
    } finally {
      setLoading(null);
    }
  };

  /* ------------------------------ forgot ------------------------------ */
  const [resetStep, setResetStep] = useState<'email' | 'code' | 'password'>('email');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newConfirm, setNewConfirm] = useState('');
  const [resetDone, setResetDone] = useState(false);
  const sendReset = async () => {
    setError(null);
    setLoading('reset');
    try {
      const res = await post<any>('/auth/forgot', { email }, { noAuth: true });
      setResetStep('code');
      toast({ kind: 'success', title: t('auth.resetSent', { email }) });
      if (res.verification?.devCode) toast({ kind: 'info', title: t('auth.devCode', { code: res.verification.devCode }), duration: 15000, icon: '🔑' });
    } catch (e) {
      fail(e);
    } finally {
      setLoading(null);
    }
  };
  const doReset = async () => {
    const passwordErrors: string[] = [];
    if (newPassword.length < 8) passwordErrors.push(t('auth.passwordTooShort'));
    if (newPassword.length > 15) passwordErrors.push(t('auth.passwordTooLong'));
    if (newPassword.length > 0 && !/[a-zA-Z]/.test(newPassword)) passwordErrors.push(t('auth.passwordNeedsLetter'));
    if (passwordErrors.length > 0) return setError(passwordErrors.join('; '));
    if (newPassword !== newConfirm) return setError(t('auth.passwordsDiffer'));
    setLoading('reset');
    try {
      await post('/auth/reset', { email, code: resetCode, password: newPassword }, { noAuth: true });
      setResetDone(true);
      sfx.success();
    } catch (e) {
      setResetCode('');
      fail(e);
    } finally {
      setLoading(null);
    }
  };

  /* ------------------------------- social ----------------------------- */
  const social = async (provider: 'google' | 'facebook') => {
    setError(null);
    setLoading(provider);
    try {
      const token = provider === 'google' ? await googleSignIn() : await facebookSignIn();
      const data = await post<any>('/auth/social', { provider, token }, { noAuth: true });
      finish(data);
    } catch (e) {
      if (e instanceof SocialError && e.code === 'not_configured') {
        toast({ kind: 'info', title: provider === 'google' ? 'Google' : 'Facebook', message: 'Client keys not configured – add VITE_GOOGLE_CLIENT_ID / VITE_FACEBOOK_APP_ID to enable this.', duration: 6000 });
      } else if (!(e instanceof SocialError && e.code === 'cancelled')) fail(e);
    } finally {
      setLoading(null);
    }
  };

  const back = () => {
    setError(null);
    setCodeSent(false);
    setCode('');
    setResetStep('email');
    setMode('choose');
  };
  const isRtl = i18n.language === 'ar';
  void lang;

  return (
    <div className="absolute inset-0 overflow-y-auto no-scrollbar">
      <AmbientBackground />
      <div className="relative mx-auto flex min-h-full w-full max-w-[440px] flex-col px-6 pb-8 pt-[calc(env(safe-area-inset-top)+16px)]">
        <div className="flex items-center justify-between">
          <button onClick={mode !== 'choose' ? back : undefined} className="flex items-center gap-2">
            <Logo size={34} />
            <span className="text-[17px] font-extrabold text-gradient-brand">VoicePlay</span>
          </button>
          <button
            onClick={() => useAppStore.getState().setLang(isRtl ? 'en' : 'ar')}
            className="h-9 rounded-full border border-line bg-night/70 px-3 text-[13px] font-semibold text-muted hover:text-ink"
          >
            {isRtl ? 'English' : 'العربية'}
          </button>
        </div>

        {/* guide character greeting */}
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, type: 'spring', stiffness: 200, damping: 22 }} className="relative mx-auto h-[210px] w-[260px]">
          <CharacterPortrait guideKey={isRtl ? 'noor' : 'luna'} anim="wave" reduced={reduce} units={4.2} centerY={1.7} flip={isRtl} />
        </motion.div>

        <AnimatePresence mode="wait">
          <motion.div key={mode} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }} className="flex flex-col">
            {mode === 'choose' && (
              <>
                <h1 className="text-center text-[26px] font-black leading-tight">{t('auth.welcomeTitle')}</h1>
                <p className="mt-1.5 text-center text-[14px] leading-relaxed text-muted">{t('auth.welcomeSubtitle')}</p>

                <div className="mt-7 flex flex-col gap-3">
                  <Button size="lg" full onClick={() => setMode('phone')} icon={<Phone className="h-5 w-5" />}>
                    {t('auth.usePhone')}
                  </Button>
                  <Button size="lg" full variant="secondary" onClick={() => setMode('email')} icon={<Mail className="h-5 w-5" />}>
                    {t('auth.useEmail')}
                  </Button>
                </div>

                <div className="my-6 flex items-center gap-3">
                  <span className="h-px flex-1 bg-white/8" />
                  <span className="text-[12px] text-muted">{t('auth.orContinueWith')}</span>
                  <span className="h-px flex-1 bg-white/8" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Button variant="outline" size="lg" loading={loading === 'google'} onClick={() => void social('google')} icon={<GoogleIcon />}>
                    {t('auth.google')}
                  </Button>
                  <Button variant="outline" size="lg" loading={loading === 'facebook'} onClick={() => void social('facebook')} icon={<FacebookIcon />}>
                    {t('auth.facebook')}
                  </Button>
                </div>

                <div className="mt-4 flex items-center justify-center gap-3">
                  <button onClick={() => { setMode('email'); setTab('signin'); }} className="text-[13px] font-semibold text-violet">
                    {t('auth.signIn')}
                  </button>
                  <span className="h-3 w-px bg-white/15" />
                  <button onClick={() => { setMode('email'); setTab('signup'); }} className="text-[13px] font-semibold text-violet">
                    {t('auth.signUp')}
                  </button>
                </div>
              </>
            )}

            {mode === 'email' && (
              <div className="rounded-3xl border border-line bg-card/80 p-5 backdrop-blur-md">
                <div className="mb-5 grid grid-cols-2 rounded-2xl bg-night/80 p-1">
                  {(['signin', 'signup'] as EmailTab[]).map((tb) => (
                    <button key={tb} onClick={() => { setTab(tb); setError(null); setFieldErrors({}); }} className={cn('relative h-10 rounded-xl text-[13px] font-bold transition-colors', tab === tb ? 'text-white' : 'text-muted')}>
                      {tab === tb && <motion.span layoutId="auth-tab" className="absolute inset-0 rounded-xl bg-gradient-to-r from-brand to-violet" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                      <span className="relative">{tb === 'signin' ? t('auth.signIn') : t('auth.signUp')}</span>
                    </button>
                  ))}
                </div>
                <div className="flex flex-col gap-3">
                  <Input type="email" label={t('auth.email')} value={email} error={fieldErrors.email} onChange={(e) => { setEmail(e.target.value); setFieldErrors((current) => ({ ...current, email: undefined })); setError(null); }} autoCapitalize="none" autoComplete="email" leftIcon={<Mail className="h-4 w-4" />} />
                  <Input
                    type="password"
                    label={t('auth.password')}
                    value={password}
                    error={fieldErrors.password}
                    onChange={(e) => { setPassword(e.target.value); setFieldErrors((current) => ({ ...current, password: undefined, confirm: undefined })); setError(null); }}
                    maxLength={tab === 'signup' ? 15 : undefined}
                    autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                    leftIcon={<KeyRound className="h-4 w-4" />}
                    hint={tab === 'signup' ? t('auth.passwordRule') : undefined}
                    onKeyDown={(e) => e.key === 'Enter' && void submitEmail()}
                  />
                  {tab === 'signup' && (
                    <Input type="password" label={t('auth.confirmPassword')} value={confirm} error={fieldErrors.confirm} onChange={(e) => { setConfirm(e.target.value); setFieldErrors((current) => ({ ...current, confirm: undefined })); setError(null); }} maxLength={15} autoComplete="new-password" leftIcon={<ShieldCheck className="h-4 w-4" />} />
                  )}
                  {tab === 'signin' && (
                    <button onClick={() => { setMode('forgot'); setError(null); }} className="self-start text-[12px] font-semibold text-muted hover:text-violet">
                      {t('auth.forgotPassword')}
                    </button>
                  )}
                  <AnimatePresence>
                    {error && (
                      <motion.p initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: [8, -8, 4, 0] }} exit={{ opacity: 0 }} className="rounded-xl bg-danger/12 px-3 py-2 text-[12px] font-medium text-danger">
                        {error}
                      </motion.p>
                    )}
                  </AnimatePresence>
                  <Button size="lg" full loading={loading === 'email'} onClick={() => void submitEmail()} icon={<ArrowRight className="h-5 w-5 rtl:rotate-180" />}>
                    {tab === 'signup' ? t('auth.createAccount') : t('auth.signIn')}
                  </Button>
                </div>
              </div>
            )}

            {mode === 'phone' && (
              <div className="rounded-3xl border border-line bg-card/80 p-5 backdrop-blur-md">
                <h2 className="text-[20px] font-extrabold">{t('auth.verifyPhone')}</h2>
                <p className="mt-1 text-[13px] text-muted">{codeSent ? t('auth.otpSent', { phone: fullPhone }) : t('auth.enterPhone')}</p>
                <div className="mt-5 flex flex-col gap-4">
                  {!codeSent ? (
                    <>
                      <Field label={t('auth.phone')}>
                        <div className="flex gap-2">
                          <select value={country.code} onChange={(e) => setCountry(DIAL_CODES.find((c) => c.code === e.target.value) ?? DIAL_CODES[0])} className="h-12 rounded-2xl border border-line bg-night px-2 text-[14px] font-semibold outline-none focus:border-brand" dir="ltr">
                            {DIAL_CODES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.flag} +{c.dial}
                              </option>
                            ))}
                          </select>
                          <input dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10 1234 5678" className="h-12 flex-1 rounded-2xl border border-line bg-night px-4 text-[15px] outline-none placeholder:text-muted/60 focus:border-brand focus:ring-4 focus:ring-brand/20" />
                        </div>
                      </Field>
                      <Button size="lg" full loading={loading === 'send'} onClick={() => void sendCode()} icon={<Phone className="h-5 w-5" />}>
                        {t('auth.sendCode')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <div className="flex flex-col items-center gap-4">
                        <OtpInput value={code} onChange={setCode} autoFocus length={6} error={error} />
                        {resendIn > 0 ? <p className="text-[12px] text-muted">{t('auth.resendIn', { s: resendIn })}</p> : (
                          <button onClick={() => void sendCode()} className="text-[12px] font-semibold text-violet">{t('auth.resend')}</button>
                        )}
                        {loading === 'verify' && <Loader2 className="h-5 w-5 animate-spin text-violet" />}
                      </div>
                      <AnimatePresence>
                        {error && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center text-[12px] font-medium text-danger">{error}</motion.p>}
                      </AnimatePresence>
                    </>
                  )}
                </div>
              </div>
            )}

            {mode === 'forgot' && (
              <div className="rounded-3xl border border-line bg-card/80 p-5 backdrop-blur-md">
                <h2 className="text-[20px] font-extrabold">{t('auth.resetTitle')}</h2>
                <p className="mt-1 text-[13px] text-muted">{resetStep === 'password' ? t('auth.newPassTitle') : t('auth.resetSubtitle')}</p>
                <div className="mt-5 flex flex-col gap-4">
                  {resetStep === 'email' && (
                    <>
                      <Input type="email" label={t('auth.email')} value={email} onChange={(e) => setEmail(e.target.value)} leftIcon={<Mail className="h-4 w-4" />} />
                      <Button size="lg" full loading={loading === 'reset'} onClick={() => void sendReset()}>{t('auth.sendReset')}</Button>
                    </>
                  )}
                  {resetStep === 'code' && (
                    <>
                      <div className="flex flex-col items-center gap-3">
                        <p className="text-[13px] text-muted">{t('auth.enterCode')}</p>
                        <OtpInput value={resetCode} onChange={(v) => { setResetCode(v); if (v.length === 6) setResetStep('password'); }} autoFocus length={6} error={error} />
                      </div>
                    </>
                  )}
                  {resetStep === 'password' && (
                    <>
                      <Input type="password" label={t('auth.newPassword')} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} maxLength={15} hint={t('auth.passwordRule')} />
                      <Input type="password" label={t('auth.confirmPassword')} value={newConfirm} onChange={(e) => setNewConfirm(e.target.value)} maxLength={15} />
                      <Button size="lg" full loading={loading === 'reset'} onClick={() => void doReset()}>{t('common.confirm')}</Button>
                    </>
                  )}
                  {resetDone && (
                    <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center gap-3 py-2 text-center">
                      <ShieldCheck className="h-10 w-10 text-success" />
                      <p className="text-[14px] font-semibold">{t('auth.resetSuccess')}</p>
                      <Button onClick={() => { setMode('email'); setTab('signin'); setResetDone(false); setResetStep('email'); }}>{t('auth.signIn')}</Button>
                    </motion.div>
                  )}
                  <AnimatePresence>
                    {error && <motion.p className="text-[12px] font-medium text-danger">{error}</motion.p>}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <p className="mt-6 text-center text-[11px] leading-relaxed text-muted/80">{t('auth.terms')}</p>
      </div>
    </div>
  );
}
