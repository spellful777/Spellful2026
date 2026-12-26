import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { DEFAULT_AVATARS, STARTER_AVATAR } from '@/lib/default-avatars';
import { finishNudge, markVisibilityAsked, nextNudge, visibilityAsked, nudgeEvent, type Nudge } from '@/lib/profile-nudge';
import { peekIntent } from '@/lib/guest-intent';
import { SPARK_TOPICS } from '@/lib/spark-topics';
import { bridgePrimary, bridgeSecondary } from './ToolBridge';

type Profile = { visibility: string; bio: string; sunSign: string; interestTags: string[]; image: string };
const already = (nudge: Nudge, profile: Profile) => nudge.kind === 'bio' ? !!profile.bio
  : nudge.kind === 'signs' ? !!profile.sunSign
  : nudge.kind === 'interests' ? profile.interestTags.length > 0
  : nudge.kind === 'avatar' ? !!profile.image && profile.image !== STARTER_AVATAR.src : false;

/** One small, skippable question at a time. */
export default function ProfileNudge({ viewerId, welcoming = false }: { viewerId: string; welcoming?: boolean }) {
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const [value, setValue] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [unseen, setUnseen] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  useEffect(() => {
    let live = true;
    const check = async () => {
      const next = nextNudge(viewerId);
      // Something the member started always comes first.
      if (!next || peekIntent('reply') || peekIntent('vote')) return;
      try {
        const response = await fetch('/api/account/profile');
        if (!response.ok) return;
        const { profile } = await response.json();
        if (!live) return;
        // A private profile hides its replies from everyone else. That matters more than a picture.
        const alone = next.kind === 'avatar' && profile.visibility === 'private' && !visibilityAsked(viewerId);
        // The welcome on Home already asks a new member for a picture.
        if (welcoming && !alone && next.kind === 'avatar') return;
        if (!alone && next.kind === 'moon') {
          const consent = await fetch('/api/account/email-consent');
          if (!consent.ok || !live) return;
          const { categories } = await consent.json() as { categories: { id: string; consented: boolean }[] };
          if (categories.some(category => category.id === 'moon_seasonal' && category.consented)) { finishNudge(viewerId, 'moon'); return; }
          if (!live) return;
        }
        setUnseen(alone);
        if (!alone && already(next, profile)) { finishNudge(viewerId, next.kind); return; }
        setValue(''); setState('idle'); setChosen((next.topics ?? []).slice(0, 5)); setNudge(next);
      } catch { /* Ask another time. */ }
    };
    void check();
    window.addEventListener(nudgeEvent, check);
    return () => { live = false; window.removeEventListener(nudgeEvent, check); };
  }, [viewerId, welcoming]);
  if (!nudge) return null;

  const close = () => { if (unseen) markVisibilityAsked(viewerId); else finishNudge(viewerId, nudge.kind); setNudge(null); };
  async function save(body: Record<string, unknown>, url = '/api/profile', method = 'PATCH') {
    setState('busy');
    try {
      const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!response.ok) throw Error();
      close();
    } catch { setState('failed'); }
  }
  const busy = state === 'busy';
  const title = unseen ? 'Only you can see your replies' : { avatar: 'Nice reply. Want a face to go with it?', signs: 'Add your Big Three to your profile?',
    interests: 'What are you into?', bio: 'New people are finding you. Say one line about yourself?', moon: 'Want a note before the next new and full moon?' }[nudge.kind];
  return <aside aria-label={title} className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg rounded-2xl border border-primary/40 bg-card p-4 shadow-2xl md:bottom-6">
    <div className="flex items-start justify-between gap-2"><h2 className="font-heading text-xl text-foreground">{title}</h2>
      <button type="button" aria-label="Not now" className="-mr-2 -mt-2 grid size-11 place-items-center text-muted-foreground" onClick={close}><X size={18} /></button></div>
    {unseen && <><p className="mt-1 text-sm text-muted-foreground">Your profile is private, so other members can’t see what you post. Going public shows your profile and posts. Your Grimoire stays private.</p>
      <div className="mt-3 flex gap-2"><button type="button" className={bridgePrimary} disabled={busy} onClick={() => void save({ profileVisibility: 'public' }, '/api/account/privacy-settings')}>Make my profile public</button>
        <button type="button" className={bridgeSecondary} onClick={close}>Stay private</button></div></>}
    {!unseen && nudge.kind === 'avatar' && <div className="mt-1 flex gap-2 overflow-x-auto pb-1">{DEFAULT_AVATARS.map(avatar =>
      <button key={avatar.key} type="button" aria-label={avatar.label} disabled={busy} className="size-16 shrink-0 overflow-hidden rounded-full border border-border" onClick={() => void save({ avatarPreset: avatar.key })}>
        <img src={avatar.src} alt="" className="size-full object-cover" /></button>)}</div>}
    {nudge.kind === 'signs' && nudge.signs && <>
      <p className="mt-1 text-sm text-muted-foreground">☉ {nudge.signs.sunSign} · ☽ {nudge.signs.moonSign}{nudge.signs.risingSign && <> · ↑ {nudge.signs.risingSign}</>}. Only the signs, never your birth details.</p>
      <button type="button" className={bridgePrimary + ' mt-3'} disabled={busy} onClick={() => void save({ ...nudge.signs })}>Add my signs</button></>}
    {nudge.kind === 'interests' && <>
      <div className="mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto">{SPARK_TOPICS.map(topic => <button key={topic} type="button" aria-pressed={chosen.includes(topic)}
        onClick={() => setChosen(list => list.includes(topic) ? list.filter(item => item !== topic) : [...list, topic].slice(-5))}
        className="min-h-11 rounded-full border border-border px-3 text-sm aria-pressed:border-primary aria-pressed:bg-primary/15">{topic}</button>)}</div>
      <button type="button" className={bridgePrimary + ' mt-3'} disabled={busy || !chosen.length} onClick={() => void save({ interestTags: chosen })}>Save interests</button></>}
    {nudge.kind === 'bio' && <form className="mt-2 flex gap-2" onSubmit={event => { event.preventDefault(); if (value.trim()) void save({ bio: value.trim() }); }}>
      <input aria-label="One-line bio" maxLength={120} value={value} onChange={event => setValue(event.target.value)} placeholder="Kitchen witch, tarot beginner…" className="min-w-0 flex-1 rounded-xl border border-border bg-muted px-3 text-base" />
      <button className={bridgePrimary} disabled={busy || !value.trim()}>Save</button></form>}
    {nudge.kind === 'moon' && <div className="mt-2 flex gap-2">
      <button type="button" className={bridgePrimary} disabled={busy} onClick={() => void save({ categories: { moon_seasonal: true } }, '/api/account/email-consent', 'POST')}>Yes, email me</button>
      <button type="button" className={bridgeSecondary} onClick={close}>No thanks</button></div>}
    {state === 'failed' && <p role="alert" className="mt-2 text-sm">Couldn’t save that. Try again.</p>}
  </aside>;
}
