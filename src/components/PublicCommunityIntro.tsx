import FolkloreLink from '@/components/FolkloreLink';
import { Helmet } from '@dr.pogodin/react-helmet';
import { Link } from 'react-router';

const title = 'A Spiritual Community for Witches | Spellful';
const description = 'Find your witch community on Spellful. Browse conversations about tarot and moon rituals, then join this free witchy social network to reply and build your Coven.';

export default function PublicCommunityIntro() {
  return (
    <section className="rounded-xl border border-primary/30 bg-card p-3">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://spellful.com/community" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
      </Helmet>
      <h1 className="font-heading text-lg">Find your witch community</h1>
      <p className="my-2 text-sm text-muted-foreground">Spellful is a witchy social network where you can ask how another reader interpreted a card or share what you tried at the last full moon. Browse the spiritual community freely. Join to reply, follow members, and build your Coven. Coming from WitchTok? Explore the <Link className="text-primary underline" to="/witchtok">WitchTok beginner’s guide</Link>.</p>
      <FolkloreLink description="Find folklore, folk magic and mythology to discuss with the community." />
      <div className="flex flex-wrap items-center gap-3">
        <Link className="social-primary" to="/signup?from=community">Create free account</Link>
        <Link className="text-sm text-primary" to="/login?redirect=%2Fcommunity">Sign in</Link>
      </div>
    </section>
  );
}
