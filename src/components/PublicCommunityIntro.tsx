import { Helmet } from '@dr.pogodin/react-helmet';
import { Link } from 'react-router';

const title = 'Witchcraft Community for Tarot, Moon Magic & Spells | Spellful';
const description = 'Browse public witchcraft conversations on Spellful. Join free to share a tarot reading, ask about a moon ritual, and build your Coven.';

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
      <h1 className="font-heading text-lg">Spellful’s witchcraft community</h1>
      <p className="my-2 text-sm text-muted-foreground">Read public conversations freely. Create an account to post, reply, follow members and build your Coven. Coming from WitchTok? Explore the <Link className="text-primary underline" to="/witchtok">WitchTok beginner’s guide</Link>.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Link className="social-primary" to="/signup?from=community">Create free account</Link>
        <Link className="text-sm text-primary" to="/login?redirect=%2Fcommunity">Sign in</Link>
      </div>
    </section>
  );
}
