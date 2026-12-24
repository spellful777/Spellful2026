import { OWL_AVATAR, OWL_NAME, OWL_TAG } from '@/lib/owl-identity';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import * as Dialog from '@radix-ui/react-dialog';
import { Button } from '@/components/ui/button';
import SolarReturnModal from '@/components/SolarReturnModal';
import { MEMBER_TABS, type MobileDestination } from '@/lib/mobile-navigation';
import { COMMUNITY_CONNECTIONS } from '@/lib/community-navigation';

const GUIDE: Record<MobileDestination, { title: string; text: string; tip: string }> = {
  Home: {
    title: 'Find your people',
    text: `I’m ${OWL_NAME}, your resident owl. Browse Sparks, follow members and reply to a conversation on Home.`,
    tip: 'Open Friends to catch up with your Coven. A gold dot marks new posts since you last opened Friends on this device.',
  },
  Tools: {
    title: 'Find tools and people',
    text: 'Open tarot, birth charts and the libraries here. Choose interests for private suggestions. Visit a member’s profile to follow them, or ask to become Coven friends.',
    tip: 'Try a topic like Moon Magic or Herbalism. You can edit these choices whenever you like.',
  },
  Post: {
    title: 'Share your first Spark',
    text: 'Post a thought or a photo. Public posts from public profiles appear on Home. Choose Coven only to share with friends.',
    tip: 'Try “What was the first tradition you learned from a friend?” Save posts you love in your Grimoire.',
  },
  Coven: {
    title: 'Practice together',
    text: 'See friend requests, open Messages or join a Coven Circle. Try the community ritual and share a reflection when you’re ready.',
    tip: `Tag me as ${OWL_TAG} or @spellful in a post or reply. Try “${OWL_TAG} where can I learn tarot?”`,
  },
  You: {
    title: 'Make yourself at home',
    text: 'Edit your profile and privacy settings, revisit saved posts in your Grimoire or open My Altar for your daily guidance.',
    tip: 'To take this tour again, choose “Take the Spellful tour” in your account.',
  },
};

interface TourDialogProps {
  onExit: (destination?: string) => Promise<void>;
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

  async function leave(destination?: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await onExit(destination);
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
            <p className="font-heading text-lg text-primary">{OWL_NAME}</p>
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
          {label === 'Tools' && <Button variant="outline" disabled={saving} className="min-h-11" onClick={() => void leave('/community/discover?settings=interests')}>Choose interests</Button>}
          {label === 'Post' && <Button variant="outline" disabled={saving} className="min-h-11" onClick={() => void leave('/community/new?kind=spark')}>Start a Spark</Button>}
          {last && <Button variant="outline" disabled={saving} className="min-h-11" onClick={() => void leave(COMMUNITY_CONNECTIONS)}>Visit Coven</Button>}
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
  // Someone who joined from a post, a reading or a library entry came back for it. Wait until they leave it.
  const reading = /^\/(?:community\/(?:post|discuss|new)|tarot|birth-chart|moon-calendar|herbs|spells)(?:\/|$)/.test(location.pathname);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function close(destination?: string) {
    if (!mounted.current) return;
    setDismissed(true);
    if (destination) navigate(destination, { replace: replay });
    else if (replay) {
      const next = new URLSearchParams(params);
      next.delete('tour');
      setParams(next, { replace: true, preventScrollReset: true });
    }
  }

  async function finish(destination?: string) {
    if (pending && !dismissed) {
      const response = await fetch('/api/account/member-tour', {
        method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId }),
      });
      if (!response.ok) throw new Error('Tour preference unavailable');
    }
    close(destination);
  }

  return replay || (pending && !dismissed && !reading) ? <TourDialog onExit={finish} onCloseForNow={() => close()} /> : <SolarReturnModal />;
}
