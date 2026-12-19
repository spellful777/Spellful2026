import { Helmet } from '@dr.pogodin/react-helmet';
import { Link } from 'react-router';
import { guidePath, seoGuides } from '@/lib/seo-guides';
const title = 'Free Tarot, Astrology & Witchcraft Guides | Spellful';
const description = 'Learn tarot, astrology, moon magic and witchcraft with 12 free beginner-friendly guides from Spellful. Explore practical spiritual tools and resources.';
const url = 'https://spellful.com/seo-guides';
export default function SeoGuidesPage() {
  const categories = [...new Set(seoGuides.map(guide => guide.category))];
  return <>
    <Helmet><title>{title}</title><meta name="description" content={description}/><link rel="canonical" href={url}/><meta property="og:title" content={title}/><meta property="og:description" content={description}/><meta property="og:url" content={url}/><meta property="og:type" content="website"/><meta name="twitter:title" content={title}/><meta name="twitter:description" content={description}/>
    <script type="application/ld+json">{JSON.stringify({'@context':'https://schema.org','@type':'CollectionPage',name:title,description,url,mainEntity:{'@type':'ItemList',itemListElement:seoGuides.map((guide,i)=>({'@type':'ListItem',position:i+1,name:guide.title,url:'https://spellful.com'+guidePath(guide.slug)}))}})}</script></Helmet>
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <p className="text-xs uppercase tracking-widest text-primary">The Spellful Guidebook</p><h1 className="mt-2 font-heading text-4xl text-foreground">Free spiritual learning guides</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">Explore tarot, astrology, lunar cycles and witchcraft at your own pace. Read these free guides, then put your learning into practice with Spellful's tools.</p>
      <div className="mt-8 grid gap-5 sm:grid-cols-2">{categories.map(category=><section key={category} className="rounded-2xl border border-border bg-card p-6"><h2 className="font-heading text-2xl text-foreground">{category}</h2><ul className="mt-4 space-y-4">{seoGuides.filter(guide=>guide.category===category).map(guide=><li key={guide.slug}><Link to={guidePath(guide.slug)} className="text-primary underline underline-offset-4">{guide.title}</Link><Link to={guide.tool} className="mt-1 block text-sm text-muted-foreground underline underline-offset-4">{guide.toolLabel}</Link></li>)}</ul></section>)}</div>
      <section className="mt-8 rounded-xl border border-primary/30 bg-card p-6"><h2 className="font-heading text-2xl">Find your people</h2><p className="mt-2 text-muted-foreground">Join a free spiritual community, share your practice and connect with fellow seekers.</p><Link to="/community" className="mt-4 inline-block text-primary underline">Explore Spellful Social</Link></section>
    </main>
  </>;
}
