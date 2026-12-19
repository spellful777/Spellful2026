# Spellful SEO release gates
Source changes are based on the GoDaddy launch branch. Rebuild and package the hosted release before publishing; do not publish the old archive.
- Run type checking, SEO policy and other existing tests, production build. Confirm actual GoDaddy deployment mode and complete server-rendered HTML on cold anonymous requests.
- Crawl all sitemap URLs: HTTP 200, HTTPS preferred origin, exactly one canonical, unique meaningful title and description, no noindex or robots conflict. Verify www/apex DNS, TLS, actual redirects and the existing preferred apex canonical; guide article canonicals use their existing trailing slash. Test true 404s.
- Review public dream symbols, academy topics, tarot and zodiac pages for genuine anonymous educational content. Private member and journal content must remain authenticated. Check previously indexed private URLs in Search Console.
- Verify direct social image URLs, actual MIME type and dimensions, and share cards on Threads, X, Facebook and messaging. Compress large assets while retaining branding.
- Validate structured data and avoid invented reviews, FAQ rich-result guarantees or unverified claims. Link guides to relevant tools and vice versa, validate the new educational guide index. Before adding spell detail and moon-event URLs to the index, verify anonymous SSR, valid slugs and accurate event times; no bulk thin content.
- Check mobile Core Web Vitals at p75: LCP <= 2.5s, INP <= 200ms, CLS <= 0.1. Optimize animation, layout, fonts and images against measurements.
- Preserve Google verification. Submit https://spellful.com/sitemap.xml in Search Console and inspect key public pages. Track impressions, clicks, CTR, nonbrand queries, index coverage, consent-respecting signup and Plus conversions. No new tracking scripts or ad services. Never capture sensitive member data.
- Earn relevant links and mentions from creators and editorial publications. Rank improvements and indexing cannot be guaranteed.

## Release boundaries
Do not merge the stale November SEO branch or deploy this draft over the current launch candidate. Preserve sign-in, the app review build, member privacy and existing web hosting settings. Production must expose robots.txt, sitemap.xml and llms.txt only on spellful.com and www.spellful.com. The latter is a supplementary AI-readable directory, not a ranking guarantee or training permission setting. Verify Google Search Console, Bing Webmaster Tools and the IndexNow key before submitting updates. Run mobile Lighthouse on home, tarot, birth chart, moon calendar, academy, and the guide directory, and measure real Core Web Vitals. No added trackers, ads, paid APIs, or fake ratings.

Run `node scripts/seo-audit.mjs https://spellful.com` after the intended build is live. For previews, verify the intentional noindex and empty sitemap separately; use a release candidate restricted to the owner's test environment for production-mode crawl validation.
