import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { bridgePrimary, bridgeSecondary } from '@/components/ToolBridge';
import { CommunityVoices } from '@/components/CommunityVoices';
import { recordHomepageMetric } from '@/lib/academy-metrics';
import { authClient, useSession } from '@/lib/auth/auth-client';
import { toSafeInternalPath } from '@/lib/auth/safe-redirect';
import { countSignup } from '@/lib/funnel';
import { peekIntent } from '@/lib/guest-intent';
import { clearPendingSignup, pendingSignup, savePendingSignup } from '@/lib/pending-signup';
import { suggestUsername } from '@/lib/username-suggestion';
import { usernameErrorMessage, validateUsernameFormat } from '@/lib/username-rules';
import { visitSource } from '@/lib/visit-source';

type Step = 'email' | 'code' | 'name';

/** Name the thing the guest is about to keep, so joining reads as saving it. */
function invitation() {
  const tarot = peekIntent('tarot');
  const chart = peekIntent('chart');
  const reply = peekIntent('reply');
  const vote = peekIntent('vote');
  const reading = peekIntent('reading');
  return { reading: reading && `Where should we keep your ${reading.entry.title}?`, tarot: tarot && `Where should we keep your ${tarot.title}?`, chart: chart && 'Where should we keep your birth chart?',
    answer: reply && 'One step, then your answer is ready to post', moon: vote && 'One step, then your vote counts' };
}

function signupSource(): string {
  const app = (window as unknown as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.();
  if (app === 'ios') return 'apple_app_store';
  if (app === 'android') return 'google_play_store';
  const source = visitSource();
  if (source !== 'other') return source;
  return window.matchMedia?.('(display-mode: standalone)').matches ? 'pwa' : '';
}

export default function SignupPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { session, isPending, refetch } = useSession();
  const [resumed, setResumed] = useState<ReturnType<typeof pendingSignup>>(null);
  const returnTo = toSafeInternalPath(params.get('redirect') ?? params.get('return') ?? resumed?.redirect) ?? '/';
  const from = params.get('from') ?? resumed?.from ?? null;
  const [step, setStep] = useState<Step>('email');
  const [oldEnough, setOldEnough] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const nameSaved = useRef(false);
  // Only a brand-new account chooses here. An older member finishing their name keeps their setting.
  const [audience, setAudience] = useState<'public' | 'private' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const verifying = useRef(false);
  // On a slow phone people type before the page is ready. Keep what they typed, and hold the button until it works.
  const emailField = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const waiting = pendingSignup();
    if (waiting) { setResumed(waiting); setEmail(waiting.email); setStep('code'); }
    else if (emailField.current?.value) setEmail(emailField.current.value);
    setReady(true);
  }, []);
  const [heading, setHeading] = useState('Join Spellful free');
  useEffect(() => {
    const held = invitation();
    setHeading((from && held[from as keyof typeof held]) || 'Join Spellful free');
  }, [from]);

  // Someone already signed in has nothing to do here, unless this page just signed them in.
  useEffect(() => {
    if (!isPending && session && step !== 'name' && !verifying.current) navigate(returnTo, { replace: true });
  }, [session, isPending, step, returnTo, navigate]);

  async function sendCode() {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const address = email.trim();
      const result = await authClient.emailOtp.sendVerificationOtp({ email: address, type: 'sign-in' });
      if (result.error) throw Error(result.error.status === 429 ? 'Too many tries. Wait a few minutes, then try again.' : 'We couldn’t send a code to that address. Check it and try again.');
      setEmail(address);
      savePendingSignup({ email: address, redirect: returnTo, from });
      if (step === 'code') setNotice('A new code is on its way.');
      setCode(''); setStep('code');
    } catch (problem) { setError(problem instanceof Error && problem.message ? problem.message : 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  }

  async function verify(otp: string) {
    if (otp.length < 6 || verifying.current) return;
    verifying.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await authClient.signIn.emailOtp({ email, otp });
      if (result.error) {
        setCode('');
        setError(result.error.code === 'PASSWORD_REQUIRED' ? 'This account uses two-factor sign-in. Sign in with your password instead.'
          : result.error.status === 429 ? 'Too many tries. Wait a few minutes, then try again.' : 'That code didn’t work. Check it, or send a new one.');
        verifying.current = false;
        return;
      }
      clearPendingSignup();
      const member = (await authClient.getSession()).data?.user as { username?: string | null; createdAt?: string | Date } | undefined;
      if (member?.username) { await refetch(); navigate(returnTo, { replace: true }); return; }
      const isNew = !!member?.createdAt && Date.now() - new Date(member.createdAt).getTime() < 3_600_000;
      if (isNew) {
        setAudience('public');
        if (from === 'homepage') recordHomepageMetric('home-signup-verified');
        countSignup();
      }
      const source = signupSource();
      if (source) void fetch('/api/account/signup-source', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source }) }).catch(() => {});
      setName(suggestUsername());
      setStep('name');
      void refetch();
    } catch { setError('Something went wrong. Please try again.'); verifying.current = false; }
    finally { setBusy(false); }
  }

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const problem = validateUsernameFormat(name);
    if (problem) { setError(usernameErrorMessage(problem)); return; }
    setBusy(true); setError('');
    try {
      // A name can only change every 30 days, so a retry must not send it again.
      if (!nameSaved.current) {
        const response = await fetch('/api/username/change', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name }) });
        if (response.status === 409) {
          setName(suggestUsername());
          setError('That name is taken. Here’s another, or try your own.');
          return;
        }
        if (!response.ok) throw Error((await response.json().catch(() => ({}))).error);
        nameSaved.current = true;
      }
      if (audience) {
        const response = await fetch('/api/account/privacy-settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profileVisibility: audience }) });
        // Internal test accounts are refused and always stay private.
        if (!response.ok && response.status !== 403) throw Error('Your name is saved, but not who can see you. Your profile is still private. Try again.');
      }
      await refetch();
      navigate(returnTo, { replace: true });
    } catch (failure) { setError((failure instanceof Error && failure.message) || 'Couldn’t save that name. Try another.'); }
    finally { setBusy(false); }
  }

  const login = '/login?redirect=' + encodeURIComponent(returnTo);
  return <main className="mx-auto min-h-[70vh] max-w-md px-4 py-8">
    <Helmet><title>Join Free | Spellful</title>
      <meta name="description" content="Join Spellful with your email to save readings and talk with other witches." />
      <meta name="robots" content="noindex" /></Helmet>
    <section className="rounded-2xl border border-border bg-card p-6">
      {step === 'email' && <form onSubmit={event => { event.preventDefault(); void sendCode(); }} className="space-y-4">
        <h1 className="font-heading text-3xl text-foreground">{heading}</h1>
        <p className="text-sm text-muted-foreground">We’ll email you a 6-digit code. No password needed. Already a member? The same code signs you in.</p>
        <div className="space-y-2"><Label htmlFor="email">Email</Label>
          <Input ref={emailField} id="email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" className="min-h-12 text-base" /></div>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-foreground">
          <input type="checkbox" required checked={oldEnough} onChange={event => setOldEnough(event.target.checked)} className="mt-1 size-4 shrink-0 accent-[hsl(var(--primary))]" />
          <span>I’m 13 or older. If I’m under 18, my parent or guardian agrees to the Terms.</span>
        </label>
        <button className={bridgePrimary + ' w-full'} disabled={busy || !ready}>{busy ? 'Sending…' : 'Email me a code'}</button>
        <p className="text-xs text-muted-foreground">By joining you agree to the <Link className="underline" to="/terms">Terms</Link> and <Link className="underline" to="/privacy">Privacy Policy</Link>. We won’t send marketing unless you ask for it.</p>
        <p className="text-sm text-muted-foreground">Prefer a password? <Link className="inline-flex min-h-11 items-center text-primary underline" to={login}>Sign in</Link></p>
      </form>}
      {step === 'code' && <form onSubmit={event => { event.preventDefault(); void verify(code); }} className="space-y-4">
        <h1 className="font-heading text-3xl text-foreground">Check your email</h1>
        <p className="text-sm text-muted-foreground">We sent a code to <strong className="text-foreground [overflow-wrap:anywhere]">{email}</strong>. You can leave this app to get it. We’ll keep your place for 10 minutes.</p>
        <InputOTP maxLength={6} value={code} onChange={value => { setCode(value); if (value.length === 6) void verify(value); }} aria-label="6-digit code" autoComplete="one-time-code" inputMode="numeric">
          <InputOTPGroup>{[0, 1, 2, 3, 4, 5].map(index => <InputOTPSlot key={index} index={index} />)}</InputOTPGroup>
        </InputOTP>
        <button className={bridgePrimary + ' w-full'} disabled={busy || code.length < 6}>{busy ? 'Checking…' : 'Continue'}</button>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={bridgeSecondary} disabled={busy} onClick={() => void sendCode()}>Send a new code</button>
          <button type="button" className={bridgeSecondary} disabled={busy} onClick={() => { clearPendingSignup(); setCode(''); setError(''); setNotice(''); setStep('email'); }}>Use another email</button>
        </div>
      </form>}
      {step === 'name' && <form onSubmit={event => void saveName(event)} className="space-y-4">
        <h1 className="font-heading text-3xl text-foreground">You’re in. This is your witch name</h1>
        <p className="text-sm text-muted-foreground">Keep it or make it yours. It’s how other members see you.</p>
        <div className="space-y-2"><Label htmlFor="username">Username</Label>
          <Input id="username" value={name} maxLength={12} disabled={nameSaved.current} autoComplete="off" spellCheck={false} onChange={event => { setName(event.target.value); setError(''); }} className="min-h-12 text-base" aria-describedby="username-rule" />
          <p id="username-rule" className="text-xs text-muted-foreground">3–12 letters and numbers. After this you can change it every 30 days.</p></div>
        {audience && <fieldset className="space-y-2" aria-describedby="audience-note">
          <legend className="mb-2 text-sm font-medium text-foreground">Who can see your profile and posts?</legend>
          {([['public', 'Public', 'Anyone can see your name, profile and public posts, even without an account. People can find and follow you.'],
            ['private', 'Private', 'Only you. Other members won’t see your posts or replies.']] as const).map(([value, label, detail]) =>
            <label key={value} className={`flex min-h-11 cursor-pointer gap-3 rounded-xl border p-3 ${audience === value ? 'border-primary bg-primary/10' : 'border-border'}`}>
              <input type="radio" name="audience" value={value} checked={audience === value} onChange={() => setAudience(value)} className="mt-1 size-4 shrink-0 accent-[hsl(var(--primary))]" />
              <span className="text-sm"><strong className="text-foreground">{label}</strong><span className="block text-muted-foreground">{detail}</span></span>
            </label>)}
          <p id="audience-note" className="text-xs text-muted-foreground">Your Grimoire and messages stay private either way. Under 18? Choose Private. You can change this anytime in your privacy settings.</p>
        </fieldset>}
        <button className={bridgePrimary + ' w-full'} disabled={busy}>{busy ? 'Saving…' : audience === 'public' ? 'Continue as public' : audience === 'private' ? 'Continue as private' : 'Continue'}</button>
        <button type="button" className={bridgeSecondary} onClick={() => navigate(returnTo, { replace: true })}>{audience ? 'Decide later and stay private' : 'Decide later'}</button>
      </form>}
      {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-foreground">{error}{error.includes('password instead') && <> <Link className="text-primary underline" to={login}>Sign in</Link></>}</p>}
    </section>
    {step === 'email' && <div className="mt-5 space-y-5">
      {from === 'tab' && <section className="rounded-2xl border border-border p-4"><h2 className="font-heading text-xl">What you’ll keep</h2>
        <ul className="mt-2 space-y-1 text-sm text-muted-foreground"><li>Tarot pulls and your birth chart, in a private Grimoire</li><li>Spells and herbs you want to try</li><li>A place in the conversation</li></ul></section>}
      <CommunityVoices />
    </div>}
  </main>;
}
