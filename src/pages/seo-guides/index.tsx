import { Helmet } from '@dr.pogodin/react-helmet';
import { Link } from 'react-router';
import { ArrowRight, BookOpen } from 'lucide-react';
import { guideGroups, guidePath } from '@/lib/public-guides';
import { SITE_URL } from '@/lib/og-meta';

const title = 'Free Witchcraft, Tarot & Astrology Guides | Spellful';
const description = 'Learn witchcraft, tarot, astrology and moon rituals with free, beginner-friendly guides. Explore tarot spreads, birth charts, moon phases and keeping a grimoire.';
const url = SITE_URL + '/seo-guides';
const guides = guideGroups.flatMap<{slug: string; title: string; description: string}>(group => [...group.guides]);
const schema = {
  '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': url + '#webpage',
  name: title, description, url, isPartOf: { '@id': SITE_URL + '/#website' },
  mainEntity: { '@type': 'ItemList', itemListElement: guides.map((guide, index) => ({
    '@type': 'ListItem', position: index + 1, name: guide.title, url: SITE_URL + guidePath(guide.slug),
  })) },
};

export default function GuidesPage() {
  return <main className="mx-auto max-w-5xl px-4 pb-12 pt-8 sm:px-6">
    <Helmet><title>{title}</title><meta name="description" content={description}/>
      <link rel="canonical" href={url}/><meta property="og:title" content={title}/>
      <meta property="og:description" content={description}/><meta property="og:url" content={url}/>
      <script type="application/ld+json">{JSON.stringify(schema).replace(/</g, '\\u003c')}</script>
    </Helmet>
    <header className="mb-8 max-w-2xl">
      <BookOpen className="mb-3 h-8 w-8 text-primary" aria-hidden="true"/>
      <h1 className="font-heading text-4xl leading-tight sm:text-5xl">Free guides to your spiritual practice</h1>
      <p className="mt-3 leading-relaxed text-muted-foreground">Start with the basics or deepen your understanding of tarot, astrology, witchcraft and the moon. Each guide is free to read without signing in.</p>
    </header>
    <div className="space-y-9">
      {guideGroups.map(group => <section key={group.title}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-2xl">{group.title}</h2>
          <Link to={group.tool} className="inline-flex min-h-11 items-center gap-2 text-sm text-primary">{group.toolLabel} <ArrowRight size={15} aria-hidden="true"/></Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {group.guides.map(guide => <Link key={guide.slug} to={guidePath(guide.slug)} className="rounded-xl border border-border bg-card p-4 hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-primary">
            <h3 className="font-semibold text-foreground">{guide.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{guide.description}</p>
            <span className="mt-3 inline-flex items-center gap-2 text-sm text-primary">Read guide <ArrowRight size={14} aria-hidden="true"/></span>
          </Link>)}
        </div>
      </section>)}
    </div>
    <section className="mt-9 rounded-xl border border-primary/30 bg-card p-5">
      <h2 className="font-heading text-2xl">Continue with Spellful Academy</h2>
      <p className="my-2 text-sm text-muted-foreground">Explore public syllabi and a free tarot sample. A free account unlocks guided lessons and saves your progress.</p>
      <Link to="/learn" className="inline-flex min-h-11 items-center gap-2 text-primary">Explore the Academy <ArrowRight size={16} aria-hidden="true"/></Link>
    </section>
  </main>;
}
