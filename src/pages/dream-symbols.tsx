import FolkloreLink from '@/components/FolkloreLink';
import { Helmet } from '@dr.pogodin/react-helmet';
import { Link, useParams } from 'react-router';
import DreamSymbolLibrary, { SymbolReading } from '@/components/DreamSymbolLibrary';
import { dreamSymbols } from '@/lib/dream-symbols';
import { searchSummary } from '@/lib/search-summary';
import scenes from '@/lib/dream-symbols/scenes.json';
import { useJsonLdSiteUrl } from '@/lib/json-ld-site-url-context';

type Scenes = { scenes: string[][]; repeat: string };
const fuller = new Map<string, Scenes>(Object.entries(scenes));

/** Entries that share a theme or category, closest first, so every symbol leads somewhere. */
function relatedSymbols(symbol: (typeof dreamSymbols)[number]) {
  const themes = new Set(symbol.themes);
  const closeness = (other: typeof symbol) => other.themes.filter(theme => themes.has(theme)).length * 2 + Number(other.category === symbol.category);
  return dreamSymbols.filter(other => other !== symbol && closeness(other) > 0)
    .sort((a, b) => closeness(b) - closeness(a)).slice(0, 6);
}

export default function DreamSymbolsPage() {
  const { slug } = useParams();
  const base = useJsonLdSiteUrl();
  const symbol = slug ? dreamSymbols.find(entry => entry.slug === slug) : undefined;
  const more = symbol && fuller.get(symbol.name);
  const title = symbol ? symbol.name + ' Dream Meaning' + (symbol.name.length > 34 ? '' : ' | Spellful') : 'Dream Symbol Library | Spellful';
  const description = (symbol && (fuller.has(symbol.name) ? `What dreaming about ${symbol.name.toLowerCase()} may bring up: common versions of the dream, cultural notes and a journal prompt.` : searchSummary(symbol.reflection))) ?? 'Explore dream symbols, cultural traditions, historical dream accounts, and journal prompts in Spellful’s free dream symbol library.';
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        {base && <link rel="canonical" href={base + '/dream-symbols' + (symbol ? '/' + symbol.slug : '')} />}
      </Helmet>
      {symbol ? (
        <article className="space-y-6">
          <Link to="/dream-symbols" className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Dream Symbol Library</Link>
          <header>
            <p className="mb-1 text-sm text-muted-foreground">{symbol.category}</p>
            <h1 className="text-4xl text-foreground" style={{ fontFamily: 'var(--font-heading)' }}>{symbol.name}<span className="sr-only"> dream meaning</span></h1>
            <p className="mt-2 text-sm text-muted-foreground">{symbol.themes.join(' · ')}</p>
          </header>
          <SymbolReading symbol={symbol} />
          {more && <section aria-labelledby="dream-versions" className="space-y-4">
            <h2 id="dream-versions" className="font-heading text-2xl text-foreground">Common versions of this dream</h2>
            {more.scenes.map(([heading, text]) => <div key={heading}>
              <h3 className="font-semibold text-foreground">{heading}</h3>
              <p className="mt-1 leading-relaxed text-muted-foreground">{text}</p>
            </div>)}
            <h3 className="font-semibold text-foreground">If the dream comes back</h3>
            <p className="!mt-1 leading-relaxed text-muted-foreground">{more.repeat}</p>
          </section>}
          <nav aria-labelledby="related-dreams">
            <h2 id="related-dreams" className="font-heading text-2xl text-foreground">Related dream symbols</h2>
            <ul className="mt-1 flex flex-wrap gap-x-5">
              {relatedSymbols(symbol).map(other => <li key={other.slug}><Link to={'/dream-symbols/' + other.slug}
                className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">{other.name}</Link></li>)}
            </ul>
          </nav>
        </article>
      ) : <DreamSymbolLibrary />}
    <FolkloreLink query="dreams" description="Explore cultural stories behind animals, mythical creatures and dream imagery." />
      </main>
  );
}
