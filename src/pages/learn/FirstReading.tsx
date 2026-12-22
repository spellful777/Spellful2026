import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { authClient } from '@/lib/auth/auth-client';
import { TAROT_CARDS } from '@/lib/tarot-data';
import { discussionPath } from '@/components/CovenConversation';
import { samplePath, sampleTitle } from '@/lib/academy-catalog';
import { recordAcademySample } from '@/lib/academy-metrics';

const art = [
  [0, '/assets/media/tarot-major-arcana-the-fool-228d5a3a.png'],
  [1, '/assets/media/tarot-major-arcana-the-magician-f28e8c67.png'],
  [2, '/assets/media/tarot-major-arcana-the-high-priestess-1e96bc02.png'],
  [8, '/assets/media/tarot-major-arcana-strength-d91a2716.png'],
  [17, '/assets/media/tarot-major-arcana-the-star-47b8ae69.png'],
  [19, '/assets/media/tarot-major-arcana-the-sun-23b0f4c3.png'],
] as const;

const draftKey = 'spellful.academy.first-reading';
type Reading = { id: string; card: number; reflection: string; expires: number };
function readDraft(id: string | null): Reading | null {
  try {
    const stored = sessionStorage.getItem(draftKey);
    if (!stored) return null;
    const draft: Reading = JSON.parse(stored);
    if (draft.expires < Date.now()) { sessionStorage.removeItem(draftKey); return null; }
    return id && draft.id === id && art[draft.card] && typeof draft.reflection === 'string' ? draft : null;
  } catch { return null; }
}
const button = 'inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50';
export default function FirstReading() {
  const { data: session, isPending } = authClient.useSession();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [reading, setReading] = useState<Reading | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const draftId = params.get('draft');
  useEffect(() => { setReading(readDraft(draftId)); setSaved(false); setError(''); }, [draftId]);
  const selected = reading && art[reading.card];
  const card = selected && TAROT_CARDS.find(c => c.id === selected[0]);

  function draw() {
    setReading({ id: crypto.randomUUID(), card: Math.floor(Math.random() * art.length), reflection: '', expires: Date.now() + 60 * 60 * 1000 });
    setError(''); setSaved(false); recordAcademySample('sample-start');
  }

  function enterAccount(path: '/signup' | '/login') {
    if (!reading) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ ...reading, expires: Date.now() + 60 * 60 * 1000 }));
      const back = samplePath + '?draft=' + reading.id;
      void navigate(path + '?redirect=' + encodeURIComponent(back));
    } catch { setError('Your browser could not keep the draft for sign-in. Copy your reflection before leaving this tab.'); }
  }

  async function save() {
    if (!card || !reading?.reflection.trim() || saving || saved) return;
    setSaving(true); setError('');
    try {
      const res = await fetch('/api/grimoire', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'tarot', title: sampleTitle + ' · ' + card.name, content: reading.reflection.trim(),
          category: 'Spellful Academy', metadata: { academyReadingId: reading.id, card: card.name } }),
      });
      if (!res.ok) throw Error();
      setSaved(true); recordAcademySample('sample-save');
      try { sessionStorage.removeItem(draftKey); } catch { /* The entry is already saved. */ }
    } catch { setError('Your reflection could not be saved. It is still here to try again.'); }
    finally { setSaving(false); }
  }

  return <main className="mx-auto max-w-2xl px-4 py-5 sm:py-8">
    <Helmet><title>{sampleTitle} · Spellful Academy</title><link rel="canonical" href={'https://spellful.com' + samplePath} />
      <meta name="description" content="Try a free five-minute tarot lesson. Draw a card, look closely at its artwork, and write your own interpretation." /></Helmet>
    <Link className="text-sm text-primary underline" to="/learn/tarot">Tarot syllabus</Link>
    <p className="mt-4 text-sm text-primary">Free sample · 5 minutes</p><h1 className="mb-2 font-serif text-4xl">{sampleTitle}</h1>
    <p>Think of a question about your day. Draw one card, then look for a color, gesture, or object that holds your attention.</p>
    <section className="my-5 rounded-2xl border border-primary/30 bg-card p-4 sm:p-6">
      <div className="flex items-start gap-4">
        <img width="104" height="160" src={selected?.[1] ?? '/assets/media/pages-resources-tarot-card-back-a6b6d055.png'}
          className="w-24 shrink-0 rounded-lg object-contain sm:w-32" alt={card ? card.name + '. ' + card.description : 'Face-down tarot card'} />
        <div aria-live="polite">{card ? <><h2 className="font-serif text-2xl">{card.name}</h2>
          <p className="mt-2 text-sm text-muted-foreground">Describe one detail in your own words. How might it connect to the question you brought?</p></>
          : <><h2 className="font-serif text-2xl">A one-card reading</h2><button className={button + ' mt-3'} onClick={draw}>Draw a card</button></>}
        </div>
      </div>
      {reading && <div className="mt-5">
        <label className="font-serif text-xl" htmlFor="academy-reflection">What does this bring to mind today?</label>
        <textarea id="academy-reflection" rows={3} maxLength={4000} readOnly={saved || saving}
          className="mt-2 w-full rounded-lg border border-border bg-background p-3 text-base"
          value={reading.reflection} onChange={e => setReading({ ...reading, reflection: e.target.value })} />
        {saved ? <p role="status" className="mt-3 text-primary">Saved to your private Grimoire. <Link className="underline" to="/grimoire">View entry in Grimoire</Link></p>
          : !isPending && (session?.session ? <button className={button + ' mt-3'} disabled={saving || !reading.reflection.trim()} onClick={() => void save()}>{saving ? 'Saving…' : 'Save to my private Grimoire'}</button>
          : <><p className="mt-2 text-sm text-muted-foreground">Keep your reflection in your private Grimoire with a free account.</p>
            <div className="mt-3 flex flex-wrap items-center gap-3"><button className={button} onClick={() => enterAccount('/signup')}>Create free account</button>
            <button className="min-h-11 px-2 text-sm text-primary underline" onClick={() => enterAccount('/login')}>Sign in</button></div></>)}
        {error && <p role="alert" className="mt-2">{error}</p>}
      </div>}
    </section>
    {card && <Link className="inline-flex min-h-11 items-center text-primary underline" to={discussionPath('card-' + card.id)}>Discuss {card.name} in Coven</Link>}
    <Link className="text-primary underline" to="/learn/tarot/three-card-story">Next lesson · Read three tarot cards as one story</Link>
  </main>;
}
