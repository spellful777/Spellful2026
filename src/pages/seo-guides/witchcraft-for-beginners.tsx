import { Helmet } from '@dr.pogodin/react-helmet';
import { SeoGuideShell, SeoGuideCtaButton } from '@/components/SeoGuideTemplate';
import { seo_guide_witchcraft } from 'virtual:content';
import { ContentListContext } from '@airo/content';

const SLUG = 'witchcraft-for-beginners';
const CANONICAL = 'https://spellful.com/seo-guides/witchcraft-for-beginners/';
const SITE_URL = 'https://spellful.com';
const ARTICLE_TITLE = seo_guide_witchcraft.title;
const ARTICLE_DESCRIPTION = seo_guide_witchcraft.description;
const ARTICLE_JSON_LD = JSON.stringify({
  '@context': 'https://schema.org', '@type': 'Article', '@id': CANONICAL + '#article',
  headline: seo_guide_witchcraft.h1, description: ARTICLE_DESCRIPTION, url: CANONICAL,
  datePublished: seo_guide_witchcraft.publishedDate, dateModified: '2026-12-01',
  author: { '@type': 'Organization', name: 'Spellful', url: SITE_URL },
  publisher: { '@type': 'Organization', name: 'Spellful', url: SITE_URL,
    logo: { '@type': 'ImageObject', url: SITE_URL + '/airo-assets/images/logo/horizontal' } },
  isPartOf: { '@id': SITE_URL + '/#website' },
}).replace(/</g, '\\u003c');

export default function WitchcraftForBeginnersPage() {
  return (
    <>
      <Helmet>
        <title>{ARTICLE_TITLE}</title>
        <meta name="description" content={ARTICLE_DESCRIPTION} />
        <meta property="og:title" content={ARTICLE_TITLE} />
        <meta property="og:description" content={ARTICLE_DESCRIPTION} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={CANONICAL} />
        <meta property="og:image" content={`${SITE_URL}/airo-assets/images/pages/og-image`} />
        <meta property="og:image:secure_url" content={`${SITE_URL}/airo-assets/images/pages/og-image`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:site_name" content="Spellful" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={ARTICLE_TITLE} />
        <meta name="twitter:description" content={ARTICLE_DESCRIPTION} />
        <meta name="twitter:image" content={`${SITE_URL}/airo-assets/images/pages/og-image`} />
        <script type="application/ld+json">{ARTICLE_JSON_LD}</script>
      </Helmet>
      <SeoGuideShell canonicalUrl={CANONICAL} slug={SLUG}>
        <div className="spellful-seo-guide__hero">
          <p className="spellful-seo-guide__eyebrow">THE SPELLFUL GUIDEBOOK</p>
          <h1 className="spellful-seo-guide__h1" id="article-h1">{seo_guide_witchcraft.h1}</h1>
        </div>
        <article className="spellful-seo-guide__article" aria-labelledby="article-h1">
          <p className="spellful-seo-guide__intro">{seo_guide_witchcraft.intro}</p>
          <SeoGuideCtaButton position="intro" slug={SLUG} />
          <hr className="spellful-seo-guide__sep" aria-hidden="true" />
          <ContentListContext field="seo_guide_witchcraft.sections">
            {seo_guide_witchcraft.sections.map((section) => (
              <section key={section.id}>
                <h2 className="spellful-seo-guide__section-heading">{section.heading}</h2>
                <p className="spellful-seo-guide__section-body">{section.body}</p>
              </section>
            ))}
          </ContentListContext>
          <p className="spellful-seo-guide__section-body mt-4">
            For your first journal page, try the <a className="text-primary underline" href="/seo-guides/how-to-create-a-grimoire/">digital grimoire guide</a>.
            If you would like a question to write about, explore Spellful’s <a className="text-primary underline" href="/shadow-work">shadow work prompts</a>.
          </p>
        </article>
      </SeoGuideShell>
    </>
  );
}