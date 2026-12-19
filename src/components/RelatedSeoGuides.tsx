import { Link } from 'react-router';
import { guidePath, seoGuides } from '@/lib/seo-guides';

export function RelatedSeoGuides({ category, exclude }: { category?: string; exclude?: string }) {
  const guides = seoGuides.filter(guide => (!category || guide.category === category) && guide.slug !== exclude);
  return <aside aria-label="Related learning guides" className="mx-auto my-6 max-w-3xl rounded-xl border border-border bg-card p-5">
    <h2 className="font-heading text-xl text-foreground">Explore the Spellful Guidebook</h2>
    <p className="mt-2 text-sm text-muted-foreground">Free, beginner-friendly resources to deepen your practice.</p>
    {category && <ul className="mt-3 space-y-2">{guides.map(guide => <li key={guide.slug}><Link className="text-primary underline underline-offset-4" to={guidePath(guide.slug)}>{guide.title}</Link></li>)}</ul>}
    <Link className="mt-3 inline-block text-sm text-primary underline underline-offset-4" to="/seo-guides">Browse all free guides</Link>
  </aside>;
}
