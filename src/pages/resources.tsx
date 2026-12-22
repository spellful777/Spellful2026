import { ResourceFeedShare } from '@/components/ResourceFeedShare';
import { RelatedSeoGuides } from '@/components/RelatedSeoGuides';
import FolkloreLink from '@/components/FolkloreLink';
import { CovenConversation } from '@/components/CovenConversation';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { resources } from 'virtual:content';
import { ResourceSpreadActions } from '@/components/ResourceSpreadActions';
import { shadowPrompt, spreadPositions } from '@/lib/resource-spreads';
import './resources.css';

const spreadImages: Record<string, string> = {
  'one-card':
    '/assets/images/dark-mystical-tarot-spread-diagram-one-s-HOyC8t.png',
  'three-card':
    '/assets/images/dark-mystical-tarot-spread-diagram-showi-SyPnb8.png',
  'celtic-cross':
    '/assets/images/dark-mystical-tarot-spread-diagram-of-th-jGekLP.png',
  'new-moon':
    '/assets/images/dark-mystical-tarot-spread-diagram-showi-kHqszr.png',
  'shadow-work':
    '/assets/images/dark-mystical-tarot-spread-diagram-showi-w2q9KL.png',
};

const topics = [
  ['tarot-suits', 'Tarot Suits'],
  ['tarot-spreads', 'Tarot Spreads'],
  ['numerology', 'Numerology'],
  ['angel-numbers', 'Angel Numbers'],
] as const;

export default function ResourcesPage() {
  const { hash, key } = useLocation();
  const target = hash.slice(1);
  const selected =
    topics.find(([id]) => id === target)?.[0] ??
    (target.startsWith('spread-')
      ? 'tarot-spreads'
      : target.startsWith('angel-')
        ? 'angel-numbers'
        : 'tarot-suits');
  useEffect(() => {
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      const section = document.getElementById(target);
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [target, key]);
  const { tarot, spreads, numerology, angelNumbers } = resources;
  return (
    <>
      <Helmet>
        <title>
          Free Tarot & Numerology Guide — Minor Arcana, Spreads & Angel Numbers
          | Spellful
        </title>
        <meta
          name="description"
          content="Free tarot reference: Minor Arcana suit meanings, 5 intuitive spreads, numerology personal year cycles, life lesson numbers, and angel numbers. No signup, no ads."
        />
        <link rel="canonical" href="https://spellful.com/resources" />
        <meta
          property="og:title"
          content="Free Tarot &amp; Numerology Guide — Minor Arcana, Spreads &amp; Angel Numbers | Spellful"
        />
        <meta
          property="og:description"
          content="Free tarot card meanings, numerology guide, intuitive spreads, and angel number reference for the modern seeker."
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://spellful.com/resources" />

        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:title"
          content="Free Tarot &amp; Numerology Guide — Minor Arcana, Spreads &amp; Angel Numbers | Spellful"
        />
        <meta
          name="twitter:description"
          content="Free tarot card meanings, numerology guide, intuitive spreads, and angel number reference for the modern seeker."
        />
        <meta
          name="twitter:image"
          content="https://spellful.com/airo-assets/uploads/pages-og-image-7ff4c824.png"
        />
        <meta
          name="twitter:image:alt"
          content="Free Tarot &amp; Numerology Guide — Spellful"
        />
        <script type="application/ld+json">
          {JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            '@id': 'https://spellful.com/resources#webpage',
            name: 'Free Tarot & Numerology Guide — Spellful',
            url: 'https://spellful.com/resources',
            description:
              'Free tarot reference with Minor Arcana suit meanings, 5 intuitive spreads, numerology personal year cycles, life lesson numbers, and angel numbers. No signup required.',
            isAccessibleForFree: true,
            isPartOf: { '@id': 'https://spellful.com/#website' },
            about: { '@id': 'https://spellful.com/#organization' },
            keywords:
              'tarot, minor arcana, numerology, moon magic, witchcraft, spellcraft, intuitive reading',
          }).replace(/</g, '\u003c')}
        </script>
      </Helmet>
      <main className="resource-guide">
        <header className="resource-hero">
          <div className="resource-width">
            <p className="resource-kicker">Spellful Resources</p>
            <h1>{resources.hero.title}</h1>
            <p>{resources.hero.subtitle}</p>
            <ResourceFeedShare path="/resources" title="Spellful Resources" />
            <nav aria-label="Resource topics">
              {topics.map(([id, name]) => (
                <Link
                  key={id}
                  to={'#' + id}
                  aria-current={selected === id ? 'location' : undefined}
                >
                  {name}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <FolkloreLink description="Browse free, sourced folklore, folk magic, mythology and historical traditions." />
        <div className="resource-width resource-body">
          <section
            hidden={selected !== 'tarot-suits'}
            aria-labelledby="tarot-suits"
          >
            <h2 id="tarot-suits" tabIndex={-1}>
              {tarot.sectionTitle}
            </h2>
            <p className="resource-intro">{tarot.intro}</p>
            <div className="resource-grid">
              {tarot.suits.map((suit) => (
                <article className="resource-card" key={suit.id}>
                  <p className="resource-kicker">{suit.element}</p>
                  <h3>{suit.name}</h3>
                  <p className="resource-theme">{suit.theme}</p>
                  <p>{suit.description}</p>
                  <p className="resource-keywords">{suit.keywords}</p>
                </article>
              ))}
            </div>
            <aside className="resource-card">
              <h3>{tarot.courtCards.title}</h3>
              <p>{tarot.courtCards.description}</p>
            </aside>
            <CovenConversation source="guide-suits" />
          </section>
          <section
            hidden={selected !== 'tarot-spreads'}
            aria-labelledby="tarot-spreads"
          >
            <h2 id="tarot-spreads" tabIndex={-1}>
              {spreads.sectionTitle}
            </h2>
            <p className="resource-intro">{spreads.intro}</p>
            {spreads.items.map((spread) => (
              <article
                className="resource-card resource-spread"
                key={spread.id}
                id={'spread-' + spread.id}
                tabIndex={-1}
              >
                <img
                  src={spreadImages[spread.id]}
                  alt={spread.name + ' card layout diagram'}
                  loading="lazy"
                  width="480"
                  height="320"
                />
                <div>
                  <p className="resource-kicker">{spread.positions}</p>
                  <h3>{spread.name}</h3>
                  <p className="resource-theme">{spread.purpose}</p>
                  <p>{spread.description}</p>
                  <details>
                    <summary>Card positions</summary>
                    <ol>
                      {spreadPositions[spread.id].map((position) => (
                        <li key={position}>{position}</li>
                      ))}
                    </ol>
                  </details>
                  {spread.id === 'shadow-work' && (
                    <aside className="resource-prompt">
                      <strong>Private reflection</strong>
                      <p>{shadowPrompt}</p>
                      <small>Save this layout to write in your Grimoire.</small>
                    </aside>
                  )}
                  {selected === 'tarot-spreads' && (
                    <ResourceSpreadActions spread={spread.id} />
                  )}
                </div>
              </article>
            ))}
            <CovenConversation source="guide-spreads" />
          </section>
          <section
            hidden={selected !== 'numerology'}
            aria-labelledby="numerology"
          >
            <h2 id="numerology" tabIndex={-1}>
              {numerology.sectionTitle}
            </h2>
            <p className="resource-intro">{numerology.intro}</p>
            <h3>{numerology.personalYear.title}</h3>
            <p>{numerology.personalYear.intro}</p>
            <div className="resource-card resource-method">
              <h4>How to calculate your Personal Year</h4>
              <p>{numerology.personalYear.howTo}</p>
              <p>
                <strong>Example</strong> · For July 3 in 2026, July gives 7, the
                day gives 3, and 2 + 0 + 2 + 6 = 10, which reduces to 1. Add 7 +
                3 + 1 = 11. Your Personal Year is 11.
              </p>
              <Link className="resource-action" to="/numerology">
                Use the numerology calculator
              </Link>
            </div>
            <div className="resource-grid resource-numbers">
              {numerology.personalYear.years.map((year) => (
                <article className="resource-card" key={year.id}>
                  <h4>
                    <b>{year.number}</b> {year.theme}
                  </h4>
                  <p>{year.description}</p>
                </article>
              ))}
            </div>
            <h3>{numerology.lifeLesson.title}</h3>
            <p>{numerology.lifeLesson.intro}</p>
            <div className="resource-card resource-method">
              <h4>How to calculate your Life Path</h4>
              <p>{numerology.lifeLesson.howTo}</p>
            </div>
            <div className="resource-grid resource-numbers">
              {numerology.lifeLesson.numbers.map((life) => (
                <article className="resource-card" key={life.id}>
                  <h4>
                    <b>{life.number}</b> {life.lesson}
                  </h4>
                  <p>{life.description}</p>
                </article>
              ))}
            </div>
            <CovenConversation source="guide-numerology" />
          </section>
          <section
            hidden={selected !== 'angel-numbers'}
            aria-labelledby="angel-numbers"
          >
            <h2 id="angel-numbers" tabIndex={-1}>
              {angelNumbers.sectionTitle}
            </h2>
            <p className="resource-intro">{angelNumbers.intro}</p>
            <nav
              className="resource-number-index"
              aria-label="Look up an angel number"
            >
              {angelNumbers.numbers.map((angel) => (
                <Link key={angel.id} to={'#angel-' + angel.id}>
                  {angel.number}
                </Link>
              ))}
            </nav>
            <div className="resource-grid resource-numbers">
              {angelNumbers.numbers.map((angel) => (
                <article
                  className="resource-card"
                  key={angel.id}
                  id={'angel-' + angel.id}
                  tabIndex={-1}
                >
                  <h3>
                    <b>{angel.number}</b> {angel.title}
                  </h3>
                  <p>{angel.meaning}</p>
                  <p className="resource-keywords">{angel.keywords}</p>
                </article>
              ))}
            </div>
            <CovenConversation source="guide-angel-numbers" />
          </section>
          <footer>
            <Link className="resource-action" to="/learn">
              Explore Spellful Academy
            </Link>
          </footer>
        </div>
        <RelatedSeoGuides />
      </main>
    </>
  );
}
