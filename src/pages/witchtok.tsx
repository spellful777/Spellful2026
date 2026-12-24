import { CommunityVoices } from '@/components/CommunityVoices';
import { bridgePrimary, bridgeSecondary } from '@/components/ToolBridge';
import FolkloreLink from '@/components/FolkloreLink';
import { Helmet } from '@dr.pogodin/react-helmet';
import { Link } from 'react-router';
import { SITE_URL } from '@/lib/og-meta';
import { witchTokGuide as guide } from '@/lib/witchtok';

const url = SITE_URL + guide.path;
const preview = SITE_URL + '/assets/media/pages-home-og-image-a991bb09.jpg';
const link = 'text-primary underline underline-offset-4';
const heading = 'mb-2 font-heading text-2xl text-foreground';

export default function WitchTokPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-8 sm:py-12">
      <Helmet>
        <title>{guide.title}</title>
        <meta name="description" content={guide.description} />
        <link rel="canonical" href={url} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={url} />
        <meta property="og:title" content={guide.title} />
        <meta property="og:description" content={guide.description} />
        <meta property="og:image" content={preview} />
        <meta property="og:image:secure_url" content={preview} />
        <meta property="og:image:type" content="image/jpeg" />
        <meta property="og:image:alt" content="Spellful artwork" />
        <meta name="twitter:title" content={guide.title} />
        <meta name="twitter:description" content={guide.description} />
        <meta name="twitter:image" content={preview} />
        <meta name="twitter:image:alt" content="Spellful artwork" />
        <script type="application/ld+json">{JSON.stringify({
          '@context': 'https://schema.org', '@type': 'Article',
          headline: guide.heading, description: guide.description, url, image: preview,
          mainEntityOfPage: url, author: { '@type': 'Organization', name: 'Spellful', url: SITE_URL },
          isPartOf: { '@id': SITE_URL + '/#website' },
        })}</script>
      </Helmet>
      <section className="mb-8 rounded-2xl border border-primary/40 bg-card p-5 text-center">
        <h2 className="font-heading text-3xl text-foreground">Came from WitchTok? Pull your first card.</h2>
        <p className="mt-2 text-sm text-muted-foreground">No account needed.</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Link className={bridgePrimary} to="/tarot#reading">Pull a card</Link>
          <a className={bridgeSecondary} href="#voices">See what witches are saying</a>
        </div>
      </section>
      <div id="voices" className="mb-8 scroll-mt-20"><CommunityVoices /></div>
      <article className="space-y-8 text-base leading-7 text-muted-foreground">
        <header className="border-b border-primary/25 pb-5">
          <h1 className="mb-4 font-heading text-4xl text-foreground sm:text-5xl">{guide.heading}</h1>
          <p>WitchTok is the name people use for the witchcraft community on TikTok. One creator might show you how they read a tarot card. Another might open a notebook full of moon observations. If a video made you want to try something yourself, pick one practice below. You can read the guides and try the tarot lesson for free.</p>
        </header>
        <section>
          <h2 className={heading}>Try the tarot pull you saw on WitchTok</h2>
          <p>Start with one card and a question you can act on, such as “What deserves my attention today?” Before looking up the card, describe one thing you see. If you draw The Fool, you might notice the traveler looking up while a small dog stands at their heels. One reader might see curiosity in that scene. Another might notice a warning they nearly missed.</p>
          <p className="mt-3"><Link className={link} to="/learn/tarot/first-reading">Try a five-minute, one-card tarot reading</Link> and write down which detail shaped your interpretation. For help reading a spread, use the <Link className={link} to="/seo-guides/how-to-read-tarot-for-beginners/">beginner’s tarot guide</Link>.</p>
        </section>
        <section>
          <h2 className={heading}>Plan a moon ritual where you live</h2>
          <p>A “full moon tonight” video can reach you days after it was filmed. Check the <Link className={link} to="/moon-calendar">moon phase calendar</Link> before choosing a night. For a simple new moon practice, write down one small thing you want to begin. At the full moon, reread the note and record what actually happened. You can do the whole practice with a pen and paper.</p>
          <p className="mt-3">The <Link className={link} to="/seo-guides/new-moon-vs-full-moon-rituals/">new moon and full moon ritual guide</Link> explains how practitioners give the two phases different meanings.</p>
        </section>
        <section>
          <h2 className={heading}>Make your first grimoire entry</h2>
          <p>A grimoire is a working record of your craft. Divide one page into four parts for the source, your question, the practice, and a reflection. Under source, write the creator’s handle and the tradition they named. Under reflection, leave room for something you would change. When two creators give the same symbol different meanings, keeping both sources lets you return to each explanation.</p>
          <p className="mt-3"><Link className={link} to="/seo-guides/how-to-create-a-grimoire/">Learn how to organize a digital grimoire or Book of Shadows</Link>, or explore <Link className={link} to="/seo-guides/witchcraft-for-beginners/">witchcraft for beginners, from a first ritual to the ethics of borrowing practices</Link>.</p>
        </section>
        <section className="rounded-2xl border border-primary/30 bg-card p-5 sm:p-6">
          <h2 className={heading}>Find a witchcraft community beyond the comments</h2>
          <p>Bring a question another reader can answer from experience. “What caught your eye first in The Fool?” gives people room to explain their reading. Credit the creator who sparked your question and ask before sharing someone else’s reading.</p>
          <p className="mt-3"><Link className={link} to="/community">Browse Spellful’s public conversations</Link>. A <Link className={link} to="/signup?redirect=%2Fcommunity">free Spellful account</Link> lets you reply, build your Coven, and save your own readings in a private Grimoire.</p>
        </section>
      </article>
    <FolkloreLink description="Research the origins of witchcraft stories, symbols and folk magic you discover on WitchTok." />
    </main>
  );
}
