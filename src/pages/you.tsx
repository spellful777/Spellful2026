import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BookOpen, ChevronRight, Crown, Eye, Layers, LockKeyhole, Orbit, PenLine, ScrollText, Settings, Wand2 } from 'lucide-react';
import AvatarWithFrame from '@/components/AvatarWithFrame';
import { itemLink, itemTitle, type LibraryItem } from '@/components/GrimoireSaved';
import { PlusLink, PlusNote } from '@/components/PlusNote';
import { bridgePrimary, bridgeSecondary } from '@/components/ToolBridge';
import { Switch } from '@/components/ui/switch';
import { saveGrimoireEntry } from '@/lib/grimoire-entry';
import { dropIntent, peekIntent } from '@/lib/guest-intent';
import { staffTools } from '@/lib/staff-tools';
import { SessionCheckRetry, useSession } from '@/lib/auth/auth-client';

async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw Error('Unavailable');
  return response.json();
}

const savedHref = (item: LibraryItem) => itemLink(item) ?? (item.kind === 'entry' && item.ownEntry ? '/grimoire?entry=' + item.id : '/grimoire?view=saved');
const savedDate = (value: string) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function RecentlyKept({ viewer }: { viewer: string }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['you-kept', viewer], staleTime: 0, retry: 1,
    queryFn: ({ signal }) => read<{ items: LibraryItem[] }>('/api/grimoire/saved?view=all&filter=all&page=1', signal),
  });
  const items = (data?.items ?? []).slice(0, 3);
  return <section aria-labelledby="you-grimoire" className="rounded-2xl border border-primary/40 bg-card p-4">
    <div className="flex items-center gap-2"><BookOpen size={20} className="text-primary" aria-hidden="true" />
      <h2 id="you-grimoire" className="font-heading text-xl text-foreground">My Grimoire</h2>
      <span className="ml-auto text-xs text-muted-foreground">Only you</span></div>
    {isPending && <p role="status" className="py-3 text-sm text-muted-foreground">Opening your Grimoire…</p>}
    {isError && <p role="alert" className="py-3 text-sm text-muted-foreground">Couldn’t load your latest pages. <button type="button" className="min-h-11 text-primary underline" onClick={() => void refetch()}>Try again</button></p>}
    {items.length > 0 && <ul className="mt-1 divide-y divide-border">{items.map(item => <li key={item.kind + item.id}>
      <Link to={savedHref(item)} className="flex min-h-12 items-center gap-3 py-2">
        <span className="min-w-0 flex-1 truncate text-sm text-foreground">{itemTitle(item)}</span>
        <time dateTime={item.savedAt} className="shrink-0 text-xs text-muted-foreground">{savedDate(item.savedAt)}</time></Link></li>)}</ul>}
    {data && !items.length && <p className="py-3 text-sm text-muted-foreground">Nothing kept yet. Save a tarot pull and it becomes your first page.</p>}
    <div className="mt-2 flex flex-wrap items-center gap-x-3">
      <Link className={bridgePrimary} to="/grimoire">Open my Grimoire</Link>
      {data && !items.length && <Link className={bridgeSecondary} to="/tarot#reading">Pull a card</Link>}
    </div>
  </section>;
}

function MoonEmails({ viewer }: { viewer: string }) {
  const client = useQueryClient();
  const key = ['you-moon-email', viewer];
  const { data: on } = useQuery({
    queryKey: key, staleTime: 0, retry: 1,
    queryFn: async ({ signal }) => !!(await read<{ categories: { id: string; consented: boolean }[] }>('/api/account/email-consent', signal))
      .categories.find(category => category.id === 'moon_seasonal')?.consented,
  });
  const save = useMutation({
    mutationFn: async (next: boolean) => {
      const response = await fetch('/api/account/email-consent', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categories: { moon_seasonal: next } }) });
      if (!response.ok) throw Error('Not saved');
      return next;
    },
    onSuccess: next => client.setQueryData(key, next),
  });
  if (on === undefined) return null;
  return <section id="moon-emails" className="scroll-mt-24 rounded-2xl border border-border bg-card p-4">
    <div className="flex items-center gap-4">
      <label htmlFor="moon-emails" className="min-w-0 flex-1"><span className="block text-sm font-medium text-foreground">Moon emails</span>
        <span className="block text-sm text-muted-foreground">A note at the new moon, full moon and sabbats</span></label>
      <Switch id="moon-emails" checked={save.isPending ? save.variables : on} disabled={save.isPending} onCheckedChange={next => save.mutate(next)} />
    </div>
    {save.isError && <p role="alert" className="mt-2 text-sm text-foreground">Couldn’t save that. Try again.</p>}
  </section>;
}

function Tile({ to, icon, label, note }: { to: string; icon: ReactNode; label: string; note: string }) {
  return <Link to={to} className="flex min-h-24 flex-col justify-between gap-2 rounded-2xl border border-primary/25 bg-card p-3">
    <span className="text-primary" aria-hidden="true">{icon}</span>
    <span><span className="block font-heading text-lg leading-tight text-foreground">{label}</span>
      <span className="block text-xs text-muted-foreground">{note}</span></span>
  </Link>;
}

function SettingsLinks({ staff }: { staff: ReturnType<typeof staffTools> }) {
  const rows = [
    { to: '/account#notifications', icon: Bell, label: 'Email and notifications', note: 'What Spellful sends you' },
    { to: '/account#security', icon: LockKeyhole, label: 'Password and security', note: 'Password, sign-in and devices' },
    { to: '/account/privacy', icon: Eye, label: 'Privacy', note: 'Who can see and message you' },
    { to: '/account/account-type', icon: Wand2, label: 'Creator account', note: 'Your status and application' },
    ...(staff ? [{ to: staff.to, icon: Crown, label: staff.label, note: 'Manage the Spellful site' }] : []),
    { to: '/account', icon: Settings, label: 'All settings', note: 'Profile, accessibility and more' },
  ];
  return <section aria-labelledby="you-settings">
    <h2 id="you-settings" className="mb-2 font-heading text-xl text-foreground">Settings</h2>
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">{rows.map(({ to, icon: Icon, label, note }) => <li key={label}>
      <Link to={to} className="flex min-h-14 items-center gap-3 px-4 py-2">
        <Icon size={18} className="shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-foreground">{label}</span>
          <span className="block text-xs text-muted-foreground">{note}</span></span>
        <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" /></Link></li>)}</ul>
  </section>;
}

/** Saves the reading a guest asked to keep before they joined. It happens once, and a failure keeps the reading. */
function KeepHeldReading({ viewer }: { viewer: string }) {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'failed'>('idle');
  const [title, setTitle] = useState('');
  const started = useRef(false);
  const asked = params.get('keep') === '1';
  async function keep() {
    const held = peekIntent('reading');
    if (!held) return;
    setTitle(held.entry.title);
    setState('busy');
    try {
      await saveGrimoireEntry(held.entry);
      dropIntent('reading');
      setState('saved');
      setParams({}, { replace: true });
      void client.invalidateQueries({ queryKey: ['you-kept', viewer] });
    } catch { setState('failed'); }
  }
  useEffect(() => {
    if (!asked || started.current) return;
    started.current = true;
    void keep();
  });
  if (state === 'idle') return null;
  return <p role={state === 'failed' ? 'alert' : 'status'} className="rounded-2xl border border-primary/40 bg-card p-4 text-sm text-foreground">
    {state === 'busy' ? 'Saving your reading…' : state === 'saved' ? `Your ${title} is in your Grimoire.`
      : <>Couldn’t save your {title}. It’s still on this device. <button type="button" className="min-h-11 text-primary underline" onClick={() => void keep()}>Try again</button></>}
  </p>;
}

/** Everything a member keeps comes first, then their settings. */
export default function YouPage() {
  const { session, isPending, sessionCheckFailed } = useSession();
  const [params] = useSearchParams();
  const viewer = session?.user.id ?? '';
  const { data: signs } = useQuery({
    queryKey: ['you-signs', viewer], enabled: !!viewer, staleTime: 300_000, retry: 1,
    queryFn: async ({ signal }) => {
      const { profile } = await read<{ profile?: { sunSign?: string; moonSign?: string } }>('/api/account/profile', signal);
      return [profile?.sunSign && '☉ ' + profile.sunSign, profile?.moonSign && '☽ ' + profile.moonSign].filter(Boolean).join(' · ');
    },
  });
  if (isPending) return <main className="min-h-screen" aria-busy="true" />;
  if (!session) return sessionCheckFailed ? <SessionCheckRetry /> : <Navigate replace to={'/login?redirect=' + encodeURIComponent(params.get('keep') === '1' ? '/you?keep=1' : '/you')} />;
  const user = session.user as typeof session.user & { username?: string | null };
  const profile = '/u/' + encodeURIComponent(user.username || '~' + user.id);
  return <main className="mx-auto min-h-screen w-full max-w-2xl space-y-4 px-4 pb-8 pt-2">
    <Helmet><title>You | Spellful</title><meta name="robots" content="noindex" /></Helmet>
    <header className="flex items-center gap-3">
      <AvatarWithFrame size={56} src={user.image} alt="" />
      <div className="min-w-0 flex-1">
        <h1 className="truncate font-heading text-2xl lining-nums text-foreground">{user.username ? '@' + user.username : user.name || 'You'}</h1>
        <Link to={profile} className="inline-flex min-h-11 items-center gap-1 text-sm text-primary">View my profile<ChevronRight size={14} aria-hidden="true" /></Link>
      </div>
      <Link to="/account" aria-label="Account settings" title="Account settings"
        className="grid size-11 shrink-0 place-items-center rounded-full border border-border text-foreground"><Settings size={20} aria-hidden="true" /></Link>
    </header>
    <KeepHeldReading viewer={viewer} />
    <RecentlyKept viewer={viewer} />
    <nav aria-label="Your spaces" className="grid grid-cols-2 gap-3">
      <Tile to="/grimoire?view=saved&type=readings" icon={<Layers size={20} />} label="My readings" note="Tarot, runes and more" />
      <Tile to="/birth-chart" icon={<Orbit size={20} />} label="My birth chart" note={signs || 'See your sun, moon and rising'} />
      <Tile to="/dream-journal" icon={<PenLine size={20} />} label="Dream journal" note="Private and locked" />
      <Tile to="/timeline" icon={<ScrollText size={20} />} label="Cosmic timeline" note="Your story and the sky" />
    </nav>
    <MoonEmails viewer={viewer} />
    <SettingsLinks staff={staffTools(user)} />
    <PlusNote className="px-2 text-center">A membership in <PlusLink /> helps keep Spellful’s tarot readings and Academy lessons free.</PlusNote>
  </main>;
}
