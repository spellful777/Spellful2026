import { ResourceFeedShare } from '@/components/ResourceFeedShare';
import FolkloreLink from '@/components/FolkloreLink';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { BookOpen, Search } from 'lucide-react';
import { authClient } from '@/lib/auth/auth-client';
import SpellIcon from '@/components/SpellIcon';
import { ACADEMY_TOPICS } from '@/lib/academy-data';
import { useAcademy } from '@/hooks/useAcademy';

import { lessonCount, nextAcademyLesson, samplePath, sampleTitle, searchAcademy } from '@/lib/academy-catalog';
import { recordAcademyMiss } from '@/lib/academy-metrics';

export default function LearnPage() {
  const { data: sessionData, isPending } = authClient.useSession();
  const isSignedIn = !!sessionData?.session;
  const { progress, topicProgress, loading } = useAcademy();
  const [search, setSearch] = useState('');

  const query = search.trim();
  const matches = searchAcademy(query);
  const next = nextAcademyLesson(progress);
  const member = isSignedIn && !loading;
  const hasResults = matches.length > 0;
  useEffect(() => {
    if (query.length < 3 || hasResults) return;
    const timer = window.setTimeout(() => recordAcademyMiss(query), 1500);
    return () => window.clearTimeout(timer);
  }, [query, hasResults]);

  return (
    <>
      <Helmet>
        <title>Free Witchcraft, Tarot & Astrology Lessons | Spellful Academy</title>
        <meta name="description" content={lessonCount + " free guided lessons, public topic syllabi, and a five-minute tarot reading at Spellful Academy."} />
        <meta property="og:title" content="Spellful Academy — Free Lessons in Astrology, Tarot & Witchcraft" />
        <meta property="og:description" content="Free guided lessons across nine topics. Learn astrology, tarot, moon magic, numerology, witchcraft, herbs, dreams, and history with quizzes and progress tracking." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://spellful.com/learn" />

        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Spellful Academy — Free Lessons in Astrology, Tarot &amp; Witchcraft" />
        <meta name="twitter:description" content="Free guided lessons across nine topics. Learn astrology, tarot, moon magic, numerology, witchcraft, herbs, dreams, and history." />
        <meta name="twitter:image" content="https://spellful.com/airo-assets/uploads/pages-og-image-7ff4c824.png" />
        <meta name="twitter:image:alt" content="Spellful Academy — Free Lessons in Astrology, Tarot &amp; Witchcraft" />
        <script type="application/ld+json">{JSON.stringify({
          "@context": "https://schema.org",
          "@type": "EducationalOrganization",
          "@id": "https://spellful.com/learn#academy",
          "name": "Spellful Academy",
          "url": "https://spellful.com/learn",
          "description": "Free guided lessons in astrology, tarot, moon phases, numerology, witchcraft, herbs & crystals, dreams, and history for modern spiritual seekers.",
          "provider": { "@id": "https://spellful.com/#organization" },
          "isPartOf": { "@id": "https://spellful.com/#website" },
          "hasCourse": ACADEMY_TOPICS.map(topic => ({ "@type": "Course", name: topic.title, url: "https://spellful.com/learn/" + topic.slug })),
        }).replace(/</g, "\u003c")}</script>
      </Helmet>

      <main className="mx-auto max-w-5xl px-4 pb-12 pt-5 sm:px-6 sm:pt-8">
        <h1 className="font-serif text-3xl text-foreground sm:text-5xl">Spellful Academy</h1>
        <div className="mt-3"><ResourceFeedShare path="/learn" title="Spellful Academy" /></div>
        <p className="mt-1 text-sm text-muted-foreground">{lessonCount} guided lessons across {ACADEMY_TOPICS.length} topics</p>
        <section aria-label="Featured practice" className="relative my-4 overflow-hidden rounded-2xl border border-primary/35 bg-gradient-to-br from-card via-card to-primary/10 p-4 sm:my-6 sm:p-6">
          <div className="flex items-center gap-4 sm:gap-6">
            <img src="/assets/media/pages-resources-tarot-card-back-a6b6d055.png" alt="" width="80" height="120"
              className="h-24 w-16 shrink-0 rounded-md object-cover shadow-lg sm:h-32 sm:w-20" />
            <div>
              <p className="text-sm text-primary">{member ? (progress.length ? 'Continue learning' : 'Begin your learning path') : 'Free sample · 5 minutes'}</p>
              <h2 className="my-1 font-serif text-2xl sm:text-3xl">{member ? next?.lesson.title ?? 'Your Academy is complete' : sampleTitle}</h2>
              <p className="text-sm text-muted-foreground">{member ? next?.lesson.subtitle ?? 'Revisit a practice or browse a public guide.' : 'Draw a card and discover what you notice in its artwork.'}</p>
              <Link className="mt-3 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
                to={member && next ? '/learn/' + next.topic.slug + '/' + next.lesson.slug : samplePath}>
                {member && next ? (progress.length ? 'Continue lesson' : 'Start lesson') : 'Try the reading'}
              </Link>
            </div>
          </div>
        </section>
        <p className="mb-4 text-muted-foreground">Discovered witchcraft on TikTok? <Link className="text-primary underline" to="/witchtok">Start with the WitchTok beginner’s guide</Link>.</p>
        <p className="mb-4 text-sm"><Link to="/seo-guides" className="text-primary underline underline-offset-4">Browse all free spiritual guides</Link> — tarot, birth charts, witchcraft and moon rituals.</p>
        <div role="search" className="relative mb-5">
          <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-3.5 size-5 text-primary" />
          <input type="search" aria-label="Search Academy lessons, topics, and guides" placeholder="Search lessons, topics, and guides"
            className="w-full rounded-full border border-border bg-card py-3 pl-12 pr-4 text-base text-foreground focus-visible:outline-primary"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {query ? <section aria-label="Search results">
          <p role="status" className="mb-3 text-sm text-muted-foreground">{matches.length ? matches.length + ' results' : 'No matches. Try a topic like tarot, dreams, or moon phases.'}</p>
          <div className="grid gap-2">{matches.map(hit => <Link key={hit.path} to={hit.path} className="block rounded-xl border border-border bg-card px-4 py-3 hover:border-primary/60">
            <span className="text-sm text-primary">{hit.kind}</span><h2 className="font-serif text-xl">{hit.title}</h2>
            <p className="text-sm text-muted-foreground">{hit.description}</p>
          </Link>)}</div>
        </section> : <section aria-labelledby="academy-topics">
          <h2 id="academy-topics" className="mb-3 font-serif text-2xl">Browse topics</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{ACADEMY_TOPICS.map(topic =>
            <Link key={topic.slug} to={'/learn/' + topic.slug} className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 hover:border-primary/60">
              <SpellIcon name={topic.icon} className="size-11 shrink-0" />
              <div className="min-w-0"><h3 className="font-serif text-xl">{topic.title}</h3>
              <p className="my-1 text-sm text-muted-foreground">{topic.subtitle}</p>
              <span className="flex items-center gap-2 text-sm text-primary"><BookOpen aria-hidden="true" size={15} />
                {topic.lessons.length} lessons{member && ' · ' + topicProgress(topic.slug, topic.lessons.length) + '% complete'}
              </span></div>
            </Link>)}</div>
        </section>}
        {!isPending && !isSignedIn && <p className="mt-6 text-sm text-muted-foreground">A free account saves your progress and unlocks every lesson. <Link to="/login?redirect=%2Flearn" className="text-primary underline">Sign in</Link></p>}
      <FolkloreLink query="" description="Explore the cultural history behind your Academy lessons, from folk magic to tarot." />
      </main>
    </>
  );
}
