import { useEffect } from 'react';
import { Helmet } from '@dr.pogodin/react-helmet';
import { Link, useLoaderData, useRevalidator } from 'react-router';
import { GuestJoinPrompt } from '@/components/GuestJoinPrompt';
import { HoroscopeSharePanel } from '@/components/HoroscopeSharePanel';
import { HoroscopeSigns } from '@/components/HoroscopeSigns';
import { ReadingFeedShare } from '@/components/ReadingFeedShare';
import ZodiacIcon from '@/components/ZodiacIcon';
import { useSession } from '@/lib/auth/auth-client';
import type { DailyHoroscope } from '@/lib/horoscope-engine';
import { formatHoroscopeDate } from '@/lib/horoscope-date';
import { horoscopeImage } from '@/lib/horoscope-share';
import { horoscopeSnapshot } from '@/lib/spark-reading';
import { useLocalHoroscopeRequest } from '@/lib/use-local-horoscope-request';
import { ZODIAC_SIGNS } from '@/lib/zodiac-data';

/** Today’s reading for one Sun sign, readable by anyone and by search engines. */
export default function SignHoroscopePage() {
  const reading = useLoaderData() as DailyHoroscope;
  const { session } = useSession();
  const { revalidate } = useRevalidator();
  // The server writes the page for the UTC day. Ask again when the reader’s own day differs, or at midnight.
  const { date } = useLocalHoroscopeRequest();
  useEffect(() => { if (date !== reading.date) void revalidate(); }, [date, reading.date, revalidate]);

  const { sign } = reading;
  const about = ZODIAC_SIGNS.find(entry => entry.name === sign)!;
  const url = 'https://spellful.com/horoscope/' + about.slug;
  const day = formatHoroscopeDate(reading.date, { month: 'long', day: 'numeric', year: 'numeric' });
  const title = `${sign} Horoscope Today: Free Daily Reading | Spellful`;
  const description = `Today’s free ${sign} horoscope (${about.dates}): a short daily reading, what to do and what to leave alone. New every day, no account needed.`;
  const image = horoscopeImage(sign);
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Article', '@id': url + '#article', headline: `${sign} Horoscope Today`,
    url, datePublished: reading.date, isAccessibleForFree: true, isPartOf: { '@id': 'https://spellful.com/#website' },
    breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://spellful.com' },
      { '@type': 'ListItem', position: 2, name: 'Horoscope', item: 'https://spellful.com/horoscope' },
      { '@type': 'ListItem', position: 3, name: sign, item: url },
    ] },
  };
  return (
    <main className="mx-auto w-full max-w-xl px-5 pb-20 pt-6">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={url} />
        <meta property="og:image" content={image} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={`${sign} daily horoscope`} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={image} />
        <script type="application/ld+json">{JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
      </Helmet>
      <header className="flex items-center gap-4">
        <ZodiacIcon sign={sign} size={56} className="block shrink-0" />
        <div>
          <h1 className="font-heading text-3xl text-foreground">{sign} Horoscope Today</h1>
          <p className="text-sm text-muted-foreground">{day} · Born {about.dates}</p>
        </div>
      </header>

      <article className="mt-8">
        <h2 className="font-heading text-4xl italic leading-tight text-foreground">{reading.headline}</h2>
        <p className="mt-5 text-lg leading-relaxed text-foreground">{reading.body}</p>
        <p className="mt-5 border-l border-primary/50 pl-4 italic leading-relaxed text-accent">{reading.planetNote}</p>
        <div className="mt-8 grid grid-cols-2 gap-6 border-t border-border pt-6">
          {([['Do', reading.do], ['Don’t', reading.dont]] as const).map(([label, items]) => <section key={label}>
            <h3 className="mb-2 text-sm font-semibold text-primary">{label}</h3>
            <ul className="space-y-2 text-foreground">{items.map(item => <li key={item}>{item}</li>)}</ul>
          </section>)}
        </div>
        <p className="mt-6 text-xs text-muted-foreground">A new reading appears every day. Horoscopes are for reflection, not prediction.</p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <HoroscopeSharePanel horoscope={reading} />
          {session && <>
            <ReadingFeedShare reading={horoscopeSnapshot(reading)} />
            <Link to="/horoscope" className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Your personal horoscope</Link>
          </>}
        </div>
      </article>

      <section className="mt-10">
        <h2 className="font-heading text-2xl text-foreground">About {sign}</h2>
        <p className="mt-2 leading-relaxed text-muted-foreground">{about.description}</p>
        <p className="mt-3 text-sm text-muted-foreground">{about.element} sign · {about.modality} · Ruled by {about.ruler} · Tarot card: {about.tarotCard}</p>
        <Link to={'/astrology/' + about.slug} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">{sign} traits, love and work</Link>
      </section>

      <div className="mt-8"><GuestJoinPrompt heading="Make it yours" returnTo="/horoscope"
        body="Create a free account for a reading that also draws on your Moon and Rising signs." /></div>

      <section className="mt-10">
        <h2 className="mb-4 font-heading text-2xl text-foreground">Today’s horoscope for every sign</h2>
        <HoroscopeSigns current={sign} />
        <p className="mt-4 text-muted-foreground">Not sure of your Moon or Rising sign? <Link to="/birth-chart" className="text-primary underline underline-offset-4">Cast a free birth chart</Link>.</p>
      </section>
    </main>
  );
}
