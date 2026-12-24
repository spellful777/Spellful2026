import { searchSummary } from '@/lib/search-summary';
import { joinPath } from '@/lib/join-path';
import { ResourceFeedShare } from '@/components/ResourceFeedShare';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { BookOpen, Search, Bookmark, Share2 } from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { folkloreEntries, folkloreCategories, folkloreSearch, folklorePath, dailyFolklore, type FolkloreEntry } from '@/lib/folklore-data';

const site = 'https://spellful.com';
const action = 'inline-flex min-h-11 items-center gap-2 rounded-xl border border-primary/40 px-3 py-2 text-sm text-primary focus-visible:ring-2 focus-visible:ring-primary';

function EntryActions({ entry }: { entry: FolkloreEntry }) {
  const { session, isPending } = useSession();
  const [busy, setBusy] = useState(false);
  const [savedOwner, setSavedOwner] = useState<string | null>(null);
  const saved = !!session && savedOwner === session.user.id;
  const [status, setStatus] = useState('');
  const url = site + folklorePath(entry.slug);
  async function save() {
    if (!session || busy || saved) return;
    setBusy(true);
    setStatus('');
    try {
      const response = await fetch('/api/grimoire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'journal', title: entry.title, content: entry.summary + '\n\nSource: ' + url, metadata: { folkloreSlug: entry.slug }, category: 'Folklore Library', tags: 'folklore, ' + entry.tags.join(', ') }),
      });
      if (!response.ok) throw new Error('Save failed');
      setSavedOwner(session.user.id);
      setStatus('Saved as a private Grimoire journal entry.');
    } catch { setStatus('Could not save this entry. Please try again.'); }
    finally { setBusy(false); }
  }
  async function share() {
    setStatus('');
    try {
      if (navigator.share) await navigator.share({ title: entry.title, url });
      else { await navigator.clipboard.writeText(url); setStatus('Link copied.'); }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setStatus('Could not share automatically. Copy the address shown below.');
    }
  }
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      {isPending ? <span className="text-sm text-muted-foreground">Checking session…</span> : session ?
        <button type="button" className={action} disabled={busy || saved} onClick={save}><Bookmark size={16} />{saved ? 'Saved to Grimoire' : busy ? 'Saving…' : 'Save to Grimoire'}</button> :
        <Link className={action} to={joinPath(folklorePath(entry.slug))}><Bookmark size={16} />Save to Grimoire</Link>}
      <ResourceFeedShare path={folklorePath(entry.slug)} title={entry.title} />
      <button type="button" className={action} onClick={share}><Share2 size={16} />Share entry</button>
      <Link className={action} to={'/community/new?folklore=' + encodeURIComponent(entry.slug)}>Discuss in Community</Link>
    </div>
    <p role="status" className="text-sm text-muted-foreground">{status}</p>
    <p className="break-all text-xs text-muted-foreground">{url}</p>
  </div>;
}
function Card({ entry }: { entry: FolkloreEntry }) {
  return <Link to={folklorePath(entry.slug)} className="block rounded-2xl border border-border bg-card p-4 hover:border-primary focus-visible:ring-2 focus-visible:ring-primary">
    <p className="text-xs text-primary">{entry.category}</p>
    <h2 className="mt-1 font-heading text-xl text-foreground">{entry.title}</h2>
    <p className="mt-1 text-xs text-muted-foreground">{entry.culture}</p>
    <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{entry.summary}</p>
    <span className="mt-3 inline-block text-sm text-primary">Read the story →</span>
  </Link>;
}
export default function FolklorePage() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const entry = folkloreEntries.find(item => item.slug === slug);
  const query = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const results = folkloreSearch(query, category);
  const daily = dailyFolklore();
  const title = entry ? entry.title + (entry.title.length > 50 ? '' : ' | Spellful') : 'Folklore Library: Witchcraft, Myth & Folk Magic | Spellful';
  const description = (entry && searchSummary(entry.summary)) ?? 'Explore free, sourced folklore, mythology, folk magic, seasonal traditions, deities, omens and the history of witchcraft.';
  const canonical = site + (entry ? folklorePath(entry.slug) : '/folklore');
  const schema = entry ? { '@context': 'https://schema.org', '@type': 'Article', headline: entry.title, description, url: canonical, isAccessibleForFree: true, citation: entry.sourceUrl } : { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Spellful Folklore Library', description, url: canonical, isAccessibleForFree: true };
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
    <Helmet>
      <title>{title}</title><meta name="description" content={description} />
      <link rel="canonical" href={canonical} /><meta property="og:title" content={title} /><meta property="og:description" content={description} />
      <meta property="og:url" content={canonical} /><meta property="og:type" content={entry ? 'article' : 'website'} />
      <script type="application/ld+json">{JSON.stringify(schema).replace(/</g, '\\u003c')}</script>
    </Helmet>
    <p className="text-sm text-primary"><Link to="/resources">Resources</Link> / <Link to="/folklore">Folklore Library</Link></p>
    {entry ? <>
      <article className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <p className="text-xs uppercase tracking-widest text-primary">{entry.category}</p>
        <h1 className="font-heading text-3xl text-foreground sm:text-5xl">{entry.title}</h1>
        <p className="text-sm text-muted-foreground">{entry.culture}</p>
        <h2 className="font-heading text-xl">Historical and cultural context</h2><p className="leading-relaxed">{entry.summary}</p>
        <h2 className="font-heading text-xl">Reflection & respectful learning</h2><p className="leading-relaxed">{entry.reflection}</p>
        <p className="text-sm text-muted-foreground">Source: <a className="text-primary underline" href={entry.sourceUrl} target="_blank" rel="noreferrer">{entry.sourceTitle}</a></p>
        <EntryActions key={entry.slug} entry={entry} />
      </article>
      <section><h2 className="mb-3 font-heading text-2xl">Continue exploring</h2><div className="grid gap-3 sm:grid-cols-2">{folkloreEntries.filter(item => item.slug !== entry.slug && (item.category === entry.category || item.related.some(path => entry.related.includes(path)))).slice(0,4).map(item => <Card key={item.slug} entry={item} />)}</div></section>
      <p className="flex flex-wrap gap-3 text-sm text-primary">{entry.related.map(path => <Link key={path} to={path} className="underline">Explore {({'/moon-ritual':'Moon Rituals','/moon-calendar':'Moon Calendar','/spells':'Spell Library','/herbs':'Herbs & Crystals','/astrology':'Astrology','/birth-chart':'Birth Chart','/dream-symbols':'Dream Symbols','/tarot':'Tarot','/learn':'Academy','/witchtok':'WitchTok guide'} as Record<string,string>)[path] ?? path}</Link>)}</p>
    </> : <>
      <header className="rounded-2xl border border-primary/30 bg-card p-5 sm:p-8">
        <BookOpen className="mb-3 text-primary" size={28} aria-hidden="true" />
        <p className="text-xs uppercase tracking-widest text-primary">Stories across cultures · Free for everyone</p>
        <h1 className="mt-2 font-heading text-4xl text-foreground sm:text-5xl">Folklore Library</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">Discover mythology, folk magic, seasonal traditions and the history behind magical symbols. Learn from documented sources and explore each tradition in its own cultural context.</p>
      </header>
      <section><h2 className="mb-2 font-heading text-2xl">Folklore of the day</h2><Card entry={daily} /></section>
      <section className="space-y-3">
        <label htmlFor="folklore-search" className="font-heading text-xl">Search the library</label>
        <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3"><Search size={18} className="text-muted-foreground"/><input id="folklore-search" className="min-h-11 w-full bg-transparent focus:outline-none" value={query} placeholder="Search stories, cultures, symbols…" onChange={event => { const next = new URLSearchParams(params); if(event.target.value) next.set('q',event.target.value); else next.delete('q'); setParams(next,{replace:true}); }} /></div>
        <div className="flex flex-wrap gap-2" aria-label="Folklore categories">{['', ...folkloreCategories].map(value => <button type="button" key={value} aria-pressed={category===value} className={action + (category===value ? ' bg-primary/10' : '')} onClick={() => { const next = new URLSearchParams(params); if(value) next.set('category',value); else next.delete('category'); setParams(next,{replace:true}); }}>{value || 'All stories'}</button>)}</div>
        <p role="status" className="text-sm text-muted-foreground">{results.length} stories</p>
        <div className="grid gap-3 sm:grid-cols-2">{results.map(item => <Card key={item.slug} entry={item} />)}</div>
        {!results.length && <p>No stories match. Try a different topic or clear the filters.</p>}
      </section>
      <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">Folklore preserves stories and beliefs, not proof of supernatural claims. Living traditions belong to their communities; public educational material does not grant permission to reproduce restricted ceremonies. Modern reflections are labeled separately from historical evidence.</p>
      <p className="text-sm text-muted-foreground">Coming from WitchTok? Start with the <Link className="text-primary underline" to="/witchtok">beginner's guide</Link> or join the <Link className="text-primary underline" to="/community">community</Link> to discuss what you've learned.</p>
    </>}
  </main>;
}
