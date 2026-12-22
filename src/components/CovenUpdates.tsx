import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { RotateCw } from 'lucide-react';
import type { CovenUpdate } from '@/lib/coven-reading';
import { COMMUNITY_UPDATES } from '@/lib/community-navigation';
import './coven-updates.css';

function HexleyQuestion({ data, reload }: { data: CovenUpdate; reload: () => Promise<void> }) {
  const [answer, setAnswer] = useState('');
  const [editing, setEditing] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const lock = useRef(false);
  async function share() {
    if (lock.current || !answer.trim()) return;
    lock.current = true;
    setSending(true);
    setNotice('');
    try {
      const response = await fetch('/api/community/posts?from=coven-question', { method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'spark', audience: 'coven', body: answer.trim(),
          covenAnswerDay: data.day, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
      if (!response.ok) throw new Error();
      setEditing(false);
      setAnswer('');
      setNotice('Shared with your Coven.');
      await reload();
    } catch { setNotice('Couldn’t share your answer. Check your connection and try again.'); }
    finally { lock.current = false; setSending(false); }
  }
  return <div className="rounded-2xl border border-border bg-card p-4">
    <p className="text-xs font-semibold uppercase tracking-widest text-primary">Hexley asks</p>
    <h3 className="my-2 font-heading text-xl">{data.question}</h3>
    {data.answers.map(a => <Link key={a.postId} to={`/community/post/${a.postId}`} className="block break-words py-1 text-sm"><strong>@{a.username}</strong> · {a.answer}</Link>)}
    {editing ? <form onSubmit={e => { e.preventDefault(); void share(); }}>
      <label className="block text-sm" htmlFor="coven-answer">Your answer · Coven only</label>
      <textarea id="coven-answer" className="my-2 w-full rounded-lg border border-border bg-background p-2" maxLength={160}
        value={answer} disabled={sending} onChange={e => setAnswer(e.target.value)} />
      <button className="coven-flip-button" disabled={sending || !answer.trim()}>{sending ? 'Sharing…' : 'Share with Coven'}</button>
      <button className="ml-3 min-h-11" type="button" disabled={sending} onClick={() => setEditing(false)}>Cancel</button>
    </form> : <button type="button" className="min-h-11 text-sm text-primary underline" onClick={() => setEditing(true)}>Answer with your Coven</button>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    <p className="mt-2 text-sm text-muted-foreground">{data.participating ? 'Chart readings appear when a Coven friend also shares placements and both profiles and zodiac signs are visible to your Coven.' : <Link className="underline" to="/birth-chart">Use my birth chart for connection readings</Link>}</p>
  </div>;
}

export default function CovenUpdates() {
  const [data, setData] = useState<CovenUpdate | null>(null);
  const [back, setBack] = useState(false);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const details = useId();
  const load = useCallback(async (reveal = false) => {
    const current = ++generation.current;
    setChecking(reveal);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const response = await fetch(`/api/coven/reading?tz=${encodeURIComponent(tz)}`, { credentials: 'include', cache: 'no-store' });
      if (!response.ok) throw new Error();
      const result: CovenUpdate = await response.json();
      if (current !== generation.current) return;
      setData(result);
      setBack(Boolean(reveal && result.connection));
      setFailed(false);
    } catch {
      if (current === generation.current) { setData(null); setBack(false); setFailed(true); }
    } finally {
      if (current === generation.current) setChecking(false);
    }
  }, []);

  useEffect(() => {
    let midnight: ReturnType<typeof setTimeout>;
    function reset() {
      ++generation.current;
      clearTimeout(midnight);
      setData(null); setBack(false); setChecking(false);
      if (document.hidden) return;
      void load();
      const next = new Date();
      next.setHours(24, 0, 0, 0);
      midnight = setTimeout(reset, Math.max(1, next.valueOf() - Date.now()));
    }
    reset();
    document.addEventListener('visibilitychange', reset);
    window.addEventListener('pageshow', reset);
    return () => {
      ++generation.current;
      clearTimeout(midnight);
      document.removeEventListener('visibilitychange', reset);
      window.removeEventListener('pageshow', reset);
    };
  }, [load]);

  if (!data && !failed) return null;
  const friend = data?.connection;
  const r = friend?.reading;
  return <section aria-label="Coven Updates">
    <div className="mb-1 flex items-center justify-between gap-3">
      <h2 className="font-heading text-2xl">Coven Updates</h2>
      <Link to={COMMUNITY_UPDATES} className="inline-flex min-h-11 items-center text-sm text-primary underline">View all updates</Link>
    </div>
    {failed ? <button className="coven-flip-button" onClick={() => void load()}>Retry Coven Updates</button>
    : friend && r ? <div className="coven-flip" data-back={back}>
      <div className="coven-flip-rotor">
        <div className="coven-flip-face" aria-hidden={back} inert={back}>
          <div className="mb-3 flex items-center gap-3">
            <span className="coven-medallions" aria-hidden="true"><img src="/images/coven/Sun.png" alt="" /><img src="/images/coven/Moon.png" alt="" /></span>
            <div className="min-w-0"><p className="text-xs uppercase tracking-widest text-primary">Your connection</p><p className="break-words font-heading text-xl">You &amp; @{friend.username}</p></div>
          </div>
          <h3 className="font-heading text-3xl">{r.title}</h3><p className="mt-2">{r.invitation}</p>
          <p className="mt-3 text-sm text-muted-foreground">{r.aspect ? `Your ${r.yours.body} · ${r.aspect.name} · their ${r.theirs.body}` : 'Your Sun signs'}</p>
        </div>
        <div id={details} className="coven-flip-face coven-flip-back" aria-hidden={!back} inert={!back}>
          <p className="break-words text-xs text-primary">You &amp; @{friend.username}</p>
          <h3 className="mb-2 font-heading text-2xl">Why this reading?</h3>
          <dl className="coven-placements">
            <div><dt>Your {r.yours.body}</dt><dd>{r.yours.position}</dd></div>
            <div><dt>Their {r.theirs.body}</dt><dd>{r.theirs.position}</dd></div>
            {r.aspect && <><div><dt>Angle between them</dt><dd>{r.aspect.separation}°</dd></div>
              <div><dt>{r.aspect.name} · {r.aspect.ideal}°</dt><dd>{r.aspect.orb}° from exact</dd></div></>}
          </dl>
          <p className="mt-2 text-sm">{r.explanation}</p>
          <p className="mt-1 text-xs text-muted-foreground">Featured today from your birth charts.</p>
        </div>
      </div>
      <div className="coven-controls">
        <button type="button" className="coven-flip-button" aria-controls={details} aria-expanded={back} aria-busy={checking}
          onClick={() => { if (back) setBack(false); else if (!checking) void load(true); }}><RotateCw aria-hidden="true" size={16} />{back ? 'Back to reading' : checking ? 'Checking…' : 'Why?'}</button>
        {!back && friend.canMessage && <Link to={`/messages?with=${encodeURIComponent(friend.username)}`} className="inline-flex min-h-11 items-center text-sm text-primary underline">Message</Link>}
      </div>
    </div> : data && <HexleyQuestion key={data.day} data={data} reload={load} />}
  </section>;
}
