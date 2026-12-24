import { Helmet } from '@dr.pogodin/react-helmet';
import { Link, useLoaderData } from 'react-router';
import { HerbSafety } from '@/components/HerbSafety';
import { HerbBridge } from '@/components/LibraryBridge';
import { herbPath, type HerbPageData } from '@/lib/herb-page';
import { searchSummary } from '@/lib/search-summary';

const list = (value: string | null) => (value ?? '').split(',').map(item => item.trim()).filter(Boolean);

/** One library entry at its own address, with every caution shown before its uses. */
export default function HerbPage() {
  const { herb, related } = useLoaderData() as HerbPageData;
  const url = 'https://spellful.com' + herbPath(herb.name);
  const title = `${herb.name} Magical Properties & Uses | Spellful`;
  const uses = list(herb.spellTypes);
  const description = searchSummary(`${herb.name} in magic: ${uses.slice(0, 4).join(', ')}. Its meanings, element, timing, folklore and safety notes.`);
  const image = 'https://spellful.com/airo-assets/images/pages/herbs/og-image';
  const facts = [
    ['Also called', herb.aliases], ['Scientific name', herb.botanicalName], ['Family', herb.plantFamily], ['Part used', herb.plantPart],
    ['Region', herb.region], ['Element', herb.element], ['Planet', herb.planet], ['Zodiac', herb.zodiac],
    ['Best timing', herb.bestTiming], ['Moon phase', herb.moonPhase], ['Often paired with', herb.spellComponents],
  ].filter(([, value]) => value?.trim());
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Article', '@id': url + '#article', headline: `${herb.name}: Magical Properties, Uses & Safety`,
    url, description, isAccessibleForFree: true, isPartOf: { '@id': 'https://spellful.com/#website' },
    breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://spellful.com' },
      { '@type': 'ListItem', position: 2, name: 'Herbs', item: 'https://spellful.com/herbs' },
      { '@type': 'ListItem', position: 3, name: herb.name, item: url },
    ] },
  };
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-20 pt-6">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={url} />
        <meta property="og:image" content={image} />
        <meta property="og:image:alt" content="Spellful magical herb library" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={image} />
        <script type="application/ld+json">{JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
      </Helmet>
      <header>
        <p className="text-sm text-primary">{herb.category}</p>
        <h1 className="font-heading text-4xl text-foreground">{herb.name}<span className="mt-1 block text-xl text-muted-foreground">Magical properties and uses</span></h1>
      </header>
      <p className="mb-6 mt-4 text-lg leading-relaxed text-foreground">{herb.magicalUses}</p>

      <HerbSafety herb={herb} />

      {uses.length > 0 && <section className="mt-6">
        <h2 className="font-heading text-2xl text-foreground">Intentions linked with {herb.name}</h2>
        <ul className="mt-2 flex flex-wrap gap-2">{uses.map(use => <li key={use} className="rounded-full border border-border bg-card px-3 py-1 text-sm capitalize text-foreground">{use}</li>)}</ul>
      </section>}

      <section className="mt-8">
        <h2 className="font-heading text-2xl text-foreground">Correspondences</h2>
        <dl className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card px-4">
          {facts.map(([label, value]) => <div key={label} className="grid grid-cols-[8rem_1fr] gap-3 py-3 text-sm">
            <dt className="text-muted-foreground">{label}</dt><dd className="text-foreground">{value}</dd>
          </div>)}
        </dl>
      </section>

      {(herb.notes || herb.traditionAttribution || herb.correspondenceProvenance) && <section className="mt-8 space-y-3 leading-relaxed text-muted-foreground">
        <h2 className="font-heading text-2xl text-foreground">Folklore and tradition</h2>
        {herb.notes && <p>{herb.notes}</p>}
        {herb.traditionAttribution && <p><strong className="text-foreground">Traditions:</strong> {herb.traditionAttribution}</p>}
        {herb.correspondenceProvenance && <p><strong className="text-foreground">Where this comes from:</strong> {herb.correspondenceProvenance}</p>}
        <p className="text-sm">Cultural practices vary. Magical associations are symbolic, not medical or scientific claims.</p>
      </section>}

      <HerbBridge name={herb.name} summary={herb.magicalUses} />

      {related.length > 0 && <section className="mt-8">
        <h2 className="font-heading text-2xl text-foreground">Related herbs and ingredients</h2>
        <ul className="mt-2 divide-y divide-border">{related.map(other => <li key={other.name} className="py-2">
          <Link to={herbPath(other.name)} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">{other.name}</Link>
          <p className="line-clamp-2 text-sm text-muted-foreground">{other.magicalUses}</p>
        </li>)}</ul>
        <Link to="/herbs" className="mt-2 inline-flex min-h-11 items-center text-primary underline underline-offset-4">See the whole herb library</Link>
      </section>}
    </main>
  );
}
