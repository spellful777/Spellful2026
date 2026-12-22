import { OfficialAccountBadge } from '@/components/OfficialAccountBadge';
import { OWL_AVATAR, OWL_NAME, OWL_TAG } from '@/lib/owl-identity';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import * as Dialog from '@radix-ui/react-dialog';
import { Button } from '@/components/ui/button';
import SolarReturnModal from '@/components/SolarReturnModal';
import { MEMBER_TABS, type MobileDestination } from '@/lib/mobile-navigation';
import { COMMUNITY_FEED } from '@/lib/community-navigation';

const GUIDE: Record<MobileDestination, { title: string; text: string; tip: string }> = {
  Home: {
    title: 'Welcome to Spellful',
    text: `I’m ${OWL_NAME}, your resident owl. Let me show you around before I get distracted by something shiny.`,
    tip: 'Start on Home for the moon phase, daily guidance and recent Coven activity. Open the moon to see what’s happening in the sky.',
  },
  Explore: {
    title: 'Find your next curiosity',
    text: 'Look up a tarot spread, cast a birth chart or meet people who share your interests. Spellful Academy has guided lessons, and Resources has references you can return to mid-reading.',
    tip: 'Try searching for “moon” to find the Moon Calendar and rituals for each phase.',
  },
  Coven: {
    title: 'Join the conversation',
    text: 'For You helps you discover posts. Following brings together accounts you follow and your Coven friends. Friends shows your Coven, and Forums is where you can settle into a topic.',
    tip: `Tag me as ${OWL_TAG} or @spellful in a post or reply. Try “${OWL_TAG} where can I learn tarot?” If I can reply in the thread, you’ll see me there. Otherwise, look in your Coven notifications.`,
  },
  Grimoire: {
    title: 'Keep what speaks to you',
    text: 'Bookmark a post in Coven and you’ll find it here with your saved readings and personal entries. Your saved collection is private.',
    tip: 'Use Dream Journal to record a dream, or Shadow Work for a guided reflection. On desktop, find your Grimoire, dashboard and reminders under My Sanctuary.',
  },
  You: {
    title: 'Make yourself at home',
    text: 'Open You to edit your profile, set your privacy and notification preferences, or adjust accessibility. On desktop, choose Profile and then My Account.',
    tip: `You can always find me in Coven by tagging ${OWL_TAG}. To see these five stops again, choose “Take the Spellful tour” in your account.`,
  },
};

interface TourDialogProps {
  onExit: (toCoven: boolean) => Promise<void>;
  onCloseForNow: () => void;
}

function TourDialog({ onExit, onCloseForNow }: TourDialogProps) {
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const label = MEMBER_TABS[step].label;
  const guide = GUIDE[label];
  const last = step === MEMBER_TABS.length - 1;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    content.current?.scrollTo?.(0, 0);
  }, [step]);

  async function leave(toCoven = false) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await onExit(toCoven);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return <Dialog.Root open onOpenChange={open => { if (!open) void leave(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[80] bg-background/85 backdrop-blur-sm" />
      <Dialog.Content ref={content} onOpenAutoFocus={event => { event.preventDefault(); heading.current?.focus(); }}
        onPointerDownOutside={event => event.preventDefault()}
        className="fixed left-1/2 top-1/2 z-[81] max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl border border-primary/35 bg-card p-4 text-foreground shadow-2xl sm:p-6">
        <div className="flex items-center gap-3">
          <img alt="" src={OWL_AVATAR} width={56} height={56} className="size-14 shrink-0 rounded-full border border-primary/45 object-cover" />
          <div className="flex-1">
            <p className="flex items-center gap-1.5 font-heading text-lg text-primary">{OWL_NAME}<OfficialAccountBadge official /></p>
            <p className="text-sm text-muted-foreground">{OWL_TAG} · Your tour guide</p>
          </div>
          <button type="button" disabled={saving} onClick={() => void leave()} className="min-h-11 rounded px-2 text-sm underline underline-offset-4">Skip tour</button>
        </div>
        <nav aria-label="Tour stops" className="my-5 grid grid-cols-5 rounded-xl border border-border bg-background/65 p-1">
          {MEMBER_TABS.map(({ label: name, Icon }, index) =>
            <button key={name} type="button" disabled={saving} aria-current={index === step ? 'step' : undefined}
              onClick={() => setStep(index)} aria-label={'Tour ' + name}
              className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-xs text-muted-foreground aria-[current=step]:bg-primary/15 aria-[current=step]:text-primary">
              <Icon size={18} aria-hidden="true" />{name}
            </button>)}
        </nav>
        <p className="text-sm font-medium text-primary">{step + 1} of {MEMBER_TABS.length} · {label}</p>
        <Dialog.Title ref={heading} tabIndex={-1} className="my-2 font-heading text-2xl leading-tight focus:outline-none">{guide.title}</Dialog.Title>
        <Dialog.Description className="text-base leading-relaxed">{guide.text}</Dialog.Description>
        <p className="my-4 border-l-2 border-primary/55 pl-3 text-base leading-relaxed">{guide.tip}</p>
        {label === 'Coven' && <div className="space-y-2 text-sm leading-relaxed">
          <p>Use the post button to share, tap Reply to join a thread, or open Messages for a private conversation.</p>
          <p><strong>Reporting a post or reply?</strong> Open its menu and choose Report. You can also reply directly to it with “{OWL_TAG} report this” to send a private report to the moderation team.</p>
        </div>}
        {failed && <div className="mt-3 text-sm">
          <p role="alert">Your tour preference couldn’t be saved. Try again, or close it for this visit.</p>
          <button type="button" className="min-h-11 underline" onClick={onCloseForNow}>Close for this visit</button>
        </div>}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          {step > 0 && <Button variant="ghost" disabled={saving} className="mr-auto min-h-11" onClick={() => setStep(step - 1)}>Back</Button>}
          {last && <Button variant="outline" disabled={saving} className="min-h-11" onClick={() => void leave(true)}>Visit Coven</Button>}
          <Button disabled={saving} className="min-h-11" onClick={() => last ? void leave() : setStep(step + 1)}>{saving ? 'Saving…' : last ? 'Finish tour' : 'Next'}</Button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export default function MemberWalkthrough({ memberId, pending }: { memberId: string; pending: boolean }) {
  const [dismissed, setDismissed] = useState(false);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const replay = location.pathname === '/account' && params.get('tour') === 'welcome';
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function close(toCoven: boolean) {
    if (!mounted.current) return;
    setDismissed(true);
    if (toCoven) navigate(COMMUNITY_FEED, { replace: replay });
    else if (replay) {
      const next = new URLSearchParams(params);
      next.delete('tour');
      setParams(next, { replace: true, preventScrollReset: true });
    }
  }

  async function finish(toCoven: boolean) {
    if (pending && !dismissed) {
      const response = await fetch('/api/account/member-tour', {
        method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId }),
      });
      if (!response.ok) throw new Error('Tour preference unavailable');
    }
    close(toCoven);
  }

  return replay || (pending && !dismissed) ? <TourDialog onExit={finish} onCloseForNow={() => close(false)} /> : <SolarReturnModal />;
}
