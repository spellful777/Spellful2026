import { LoungeNorms } from '@/components/LoungeNorms';
import { VISIBLE_COUNT } from '@/lib/quick-reactions';
import SparkCard from '@/components/SparkCard';
import { JoinForum } from '@/components/ForumDirectory';
import { COMMUNITY_GROUPS } from '@/lib/community-navigation';
import { useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { motion } from 'motion/react';
import {
  ArrowLeft, PenLine,
  Sparkles,
} from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { community_category } from 'virtual:content';
import { useCommunityCategories, useCommunityPosts, type PostFilter } from '@/hooks/useCommunity';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

const FILTERS: { value: PostFilter; label: string }[] = [
  { value: 'active', label: 'Active' }, { value: 'chronological', label: 'New' },
];

export default function CategoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const { session } = useSession();
  const [joined, setJoined] = useState<Record<string, boolean>>({});
  const [params, setParams] = useSearchParams();
  const filter: PostFilter = params.get('filter') === 'chronological' ? 'chronological' : 'active';
  const number = Number(params.get('page'));
  const page = Number.isSafeInteger(number) && number > 0 ? number : 1;
  const listTitle = useRef<HTMLHeadingElement>(null);

  const { categories, loading: catsLoading } = useCommunityCategories();
  const category = categories.find((c) => c.slug === slug);
  const { posts, total, pages, loading: postsLoading, error, reload } = useCommunityPosts(filter, slug, page, undefined, true, 'forum', session?.user.id);

  function browse(next: number, order: PostFilter = filter) {
    const updated = new URLSearchParams(params);
    if (next === 1) updated.delete('page'); else updated.set('page', String(next));
    if (order === 'active') updated.delete('filter'); else updated.set('filter', order);
    setParams(updated, {preventScrollReset:true});
    listTitle.current?.focus();
  }

  const title = category ? `${category.name} — Spellful Community` : 'Category — Spellful Community';

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={category?.description ?? 'Browse community discussions.'} />
        <meta name="robots" content="noindex" />
      </Helmet>

      <main className="min-h-screen">
        {/* Header */}
        <section className="border-b border-border bg-[hsl(var(--card-deep))]">
          <div className="max-w-4xl mx-auto px-4 py-8">
            <Link to={COMMUNITY_GROUPS} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-4">
              <ArrowLeft className="w-3.5 h-3.5" /> Forums
            </Link>

            {catsLoading ? (
              <Skeleton className="h-10 w-64" />
            ) : category ? (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: 'easeOut' as const }}
              >
                <h1 className="font-heading text-2xl md:text-3xl text-foreground mb-1">{category.name}</h1>
                <p className="text-sm text-muted-foreground">{category.description}</p>
                <JoinForum viewer={session?.user.id} forum={{...category, joined: joined[category.slug] ?? category.joined}} changed={v => setJoined(s => ({...s,[category.slug]:v}))} />
                {total >= VISIBLE_COUNT && <p className="text-xs text-muted-foreground mt-1">{total} discussions</p>}
              </motion.div>
            ) : (
              <h1 className="font-heading text-2xl text-foreground">Category not found</h1>
            )}
          </div>
        </section>

        <div className="max-w-4xl mx-auto px-4 py-6">
          {slug === 'witches-lounge' && <div className="mb-4"><LoungeNorms open={!session} /></div>}
          {/* Toolbar */}
          <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
            <div role="group" aria-label="Sort discussions" className="flex items-center gap-1">
              {FILTERS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button" aria-pressed={filter === value}
                  onClick={() => browse(1, value)}
                  className={`min-h-11 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    filter === value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {category && <Button asChild className="min-h-11 gap-2">
              <Link to={'/community/new?kind=spark&forum=' + encodeURIComponent(category.slug)}>
                <PenLine aria-hidden className="w-3.5 h-3.5" /> Post to forum
              </Link>
            </Button>}
          </div>

          {category && <Link className="inline-flex min-h-11 items-center text-sm text-primary underline" to={'/community/new?category=' + category.id}>Start a long-form discussion</Link>}
          <h2 ref={listTitle} tabIndex={-1} className="my-3 scroll-mt-24 text-base font-semibold focus-visible:outline-primary">
            {filter === 'active' ? 'Active' : 'Newest'} discussions · Page {page}
          </h2>
          {postsLoading ? (
            <div role="status" className="space-y-3">
              <span className="sr-only">Loading discussions…</span>
              {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
            </div>
          ) : error ? <button onClick={reload}>Couldn’t load discussions. Retry</button> : posts.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center">
              <Sparkles className="w-8 h-8 text-primary/40 mx-auto mb-3" />
              <p role="status" className="text-sm text-muted-foreground">{page > 1 ? 'No more discussions on this page.' : community_category.emptyText}</p>
              {page > 1 ? <Button className="mt-4 min-h-11" onClick={() => browse(1)}>First page</Button> :
                category && <Button asChild variant="outline" className="min-h-11 gap-2 mt-4">
                  <Link to={'/community/new?category=' + category.id}>
                    <PenLine aria-hidden className="w-3.5 h-3.5" /> {community_category.startFirstLabel}
                  </Link>
                </Button>}
            </div>
          ) : (
            <div className="space-y-2">
              {posts.map((post) => <SparkCard compact key={post.id} post={post} canInteract={!!session} />)}
            </div>
          )}

          {/* Pagination */}
          {pages > 1 && (
            <nav aria-label="Discussion pages" className="flex items-center justify-center gap-2 mt-6">
              <Button variant="outline" className="min-h-11" disabled={page <= 1} onClick={() => browse(page - 1)}>
                Previous
              </Button>
              <span className="text-xs text-muted-foreground">Page {page} of {pages}</span>
              <Button variant="outline" className="min-h-11" disabled={page >= pages} onClick={() => browse(page + 1)}>
                Next
              </Button>
            </nav>
          )}
        </div>
      </main>
    </>
  );
}
