import { Helmet } from '@dr.pogodin/react-helmet';
import { Link, useLocation } from 'react-router';

const title = 'A Spiritual Community for Witches | Spellful';
const description = 'Find your witch community on Spellful. Browse conversations about tarot and moon rituals, then join this free witchy social network to reply and build your Coven.';

export default function PublicCommunityIntro() {
  const { pathname } = useLocation();
  return (
    <section className="rounded-xl border border-primary/30 bg-card p-3">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={'https://spellful.com' + pathname} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
      </Helmet>
      <h1 className="font-heading text-xl">Find your magic. Find your people.</h1>
      <p className="mb-2 mt-1 text-sm text-muted-foreground">We’re new. Be one of the first voices here. Read anything you like, then join to reply and build your Coven.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Link className="social-primary" to="/signup?from=community&redirect=%2Fcommunity">Join free</Link>
        <Link className="inline-flex min-h-11 items-center text-sm text-primary" to="/community/search">Find a post</Link>
      </div>
    </section>
  );
}
