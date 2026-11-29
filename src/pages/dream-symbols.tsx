import { Helmet } from '@dr.pogodin/react-helmet';
import { Link, useParams } from 'react-router';
import DreamSymbolLibrary, { SymbolReading } from '@/components/DreamSymbolLibrary';
import { dreamSymbols } from '@/lib/dream-symbols';
import { useJsonLdSiteUrl } from '@/lib/json-ld-site-url-context';

export default function DreamSymbolsPage() {
  const { slug } = useParams();
  const base = useJsonLdSiteUrl();
  const symbol = slug ? dreamSymbols.find(entry => entry.slug === slug) : undefined;
  const title = symbol ? symbol.name + ' in Dreams | Spellful Dream Symbol Library' : 'Dream Symbol Library | Spellful';
  const description = symbol?.reflection ?? 'Explore dream symbols, cultural traditions, historical dream accounts, and journal prompts in Spellful’s free dream symbol library.';
  const canonical = base ? base + '/dream-symbols' + (symbol ? '/' + symbol.slug : '') : undefined;
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content={symbol ? 'article' : 'website'} />
        <meta name="twitter:card" content="summary" />
        {canonical && <link rel="canonical" href={canonical} />}
        {canonical && <meta property="og:url" content={canonical} />}
      </Helmet>
      {symbol ? (
        <article className="space-y-6">
          <Link to="/dream-symbols" className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Dream Symbol Library</Link>
          <header>
            <p className="mb-1 text-sm text-muted-foreground">{symbol.category}</p>
            <h1 className="text-4xl text-foreground" style={{ fontFamily: 'var(--font-heading)' }}>{symbol.name}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{symbol.themes.join(' · ')}</p>
          </header>
          <SymbolReading symbol={symbol} />
        </article>
      ) : <DreamSymbolLibrary />}
    </main>
  );
}
