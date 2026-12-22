import { Link } from 'react-router';
import { guideGroups, guidePath } from '@/lib/public-guides';

type GuideGroupTitle = (typeof guideGroups)[number]['title'];

export function RelatedSeoGuides({ group }: { group?: GuideGroupTitle }) {
  const guides = guideGroups.find(item => item.title === group)?.guides;

  return (
    <aside aria-label="Related learning guides" className="mx-auto my-6 max-w-3xl rounded-xl border border-border bg-card p-5">
      <h2 className="font-heading text-xl">Explore the Spellful Guidebook</h2>
      {guides && <ul className="mt-3 space-y-2">
        {guides.map(guide => <li key={guide.slug}>
          <Link className="text-primary underline underline-offset-4" to={guidePath(guide.slug)}>{guide.title}</Link>
        </li>)}
      </ul>}
      <Link className="mt-3 inline-block text-sm text-primary underline underline-offset-4" to="/seo-guides">
        Browse all free guides
      </Link>
    </aside>
  );
}
