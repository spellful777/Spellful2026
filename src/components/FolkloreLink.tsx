import { Link } from 'react-router';
import { BookOpen } from 'lucide-react';
export default function FolkloreLink({ query = '', description = 'Explore sourced folklore, mythology, folk magic and cultural traditions.' }: { query?: string; description?: string }) {
  return <aside className="mx-auto my-4 w-full max-w-5xl px-4">
    <Link to={'/folklore' + (query ? '?q=' + encodeURIComponent(query) : '')} className="flex items-center gap-3 rounded-xl border border-primary/30 bg-card p-4 focus-visible:ring-2 focus-visible:ring-primary">
      <BookOpen className="shrink-0 text-primary" size={22} aria-hidden="true" />
      <div><span className="font-heading text-lg text-foreground">Folklore Library</span><p className="text-sm text-muted-foreground">{description}</p><span className="text-sm text-primary">Explore stories →</span></div>
    </Link>
  </aside>;
}
