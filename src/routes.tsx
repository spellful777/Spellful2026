import React, { lazy, Suspense } from 'react';
import { Navigate, redirect, RouteObject } from 'react-router';
import { canonicalSiteOrigin, SITE_URL } from './lib/og-meta';
import type { publicProfilePreview } from './server/lib/public-profile-preview';
import type { publicPostThread } from './server/lib/public-post-thread';

// Lazy-load every page so the preview only fetches the current page's module
// rather than all 95+ at once (which overwhelmed the dev-server connection limit).
// ProdNotFoundPage stays eager so SSR renderToString never hits a Suspense boundary
// on 404 routes and aborts to client rendering.
import ProdNotFoundPage from './pages/_404';

const WitchTokPage = lazy(() => import('./pages/witchtok'));
const HomePage = lazy(() => import('./pages/index'));
const ResourcesPage = lazy(() => import('./pages/resources'));
const FolklorePage = lazy(() => import('./pages/folklore'));
const MoonCalendarPage = lazy(() => import('./pages/moon-calendar'));
const BirthChartPage = lazy(() => import('./pages/birth-chart'));
const AboutPage = lazy(() => import('./pages/about'));
const HerbsPage = lazy(() => import('./pages/herbs'));
const HerbPage = lazy(() => import('./pages/herbs/[slug]'));
const LoginPage = lazy(() => import('./pages/login'));
const SignupPage = lazy(() => import('./pages/signup'));
const ForgotPasswordPage = lazy(() => import('./pages/forgot-password'));
const AccountPage = lazy(() => import('./pages/account'));
const PrivacySanctuaryPage = lazy(() => import('./pages/account/privacy'));
const ProfileStudioPage = lazy(() => import('./pages/account/profile'));
const EditProfilePage = lazy(() => import('./pages/account/edit-profile'));
const SecurityPage = lazy(() => import('./pages/account/security'));
const AstrologySettingsPage = lazy(() => import('./pages/account/astrology'));
const SensoryPage = lazy(() => import('./pages/account/sensory'));
const AccessibilityPage = lazy(() => import('./pages/account/accessibility'));
const AccountTypePage = lazy(() => import('./pages/account/account-type'));
const GrimoirePage = lazy(() => import('./pages/grimoire'));
const TarotPage = lazy(() => import('./pages/tarot'));
const MoonRitualPage = lazy(() => import('./pages/moon-ritual'));
const YouPage = lazy(() => import('./pages/you'));
const DashboardPage = lazy(() => import('./pages/dashboard'));
const TimelinePage = lazy(() => import('./pages/timeline'));
const CalendarPage = lazy(() => import('./pages/calendar'));
const ShadowWorkPage = lazy(() => import('./pages/shadow-work'));
const DreamSymbolsPage = lazy(() => import('./pages/dream-symbols'));
const DreamJournalPage = lazy(() => import('./pages/dream-journal'));
const SanctuaryPage = lazy(() => import('./pages/sanctuary'));
const SpellsPage = lazy(() => import('./pages/spells/index'));
const SpellDetailPage = lazy(() => import('./pages/spells/[slug]'));
const SubmitSpellPage = lazy(() => import('./pages/spells/submit'));
const AdminDashboardPage = lazy(() => import('./pages/admin/dashboard'));
const AdminApplicationsPage = lazy(() => import('./pages/admin/applications'));
const AdminModeratorPage = lazy(() => import('./pages/admin/moderator'));
const AdminCommunityAdminPage = lazy(() => import('./pages/admin/community-admin'));
const MyApplicationsPage = lazy(() => import('./pages/account/applications'));
const PlusPage = lazy(() => import('./pages/plus'));
const AdminSpellsPage = lazy(() => import('./pages/admin/spells'));
const AdminCommunityPage = lazy(() => import('./pages/admin/community'));
const AdminRolesPage = lazy(() => import('./pages/admin/roles'));
const AdminEngagementPage = lazy(() => import('./pages/admin/engagement'));
const CommandCenterPage = lazy(() => import('./pages/admin/command-center'));
const CreatorApplicationPage = lazy(() => import('./pages/creator-application'));
const CreatorsPage = lazy(() => import('./pages/creators'));
const OrganizationsPage = lazy(() => import('./pages/organizations'));
const CirclesPage = lazy(() => import('./pages/circles'));
const UnsubscribePage = lazy(() => import('./pages/unsubscribe'));
const EmailPreferencesPage = lazy(() => import('./pages/email-preferences'));
const NumerologyPage = lazy(() => import('./pages/numerology'));
const RunesPage = lazy(() => import('./pages/runes'));
const CompatibilityPage = lazy(() => import('./pages/compatibility'));
const ProfilePage = lazy(() => import('./pages/profile/[username]'));
const UserProfilePage = lazy(() => import('./pages/u/[username]'));
const MessagesPage = lazy(() => import('./pages/messages'));
const PrivacyPage = lazy(() => import('./pages/privacy'));
const TermsPage = lazy(() => import('./pages/terms'));
const CommunityPage = lazy(() => import('./pages/community/index'));
const CommunityCategoryPage = lazy(() => import('./pages/community/[slug]'));
const CommunityPostPage = lazy(() => import('./pages/community/post/[id]'));
const DiscussionPage = lazy(() => import('./components/CovenConversation'));
const CommunityDiscoverPage = lazy(() => import('./pages/community/discover'));
const CommunityNewPage = lazy(() => import('./pages/community/new'));
const CommunityNotificationsPage = lazy(() => import('./pages/community/notifications'));
const CommunityActivityUpdatePage = lazy(() => import('./pages/community/notifications/[id]'));
const CommunityHelpGettingStartedPage = lazy(() => import('./pages/community/help/getting-started'));
const CommunityHelpFaqPage = lazy(() => import('./pages/community/help/faq'));
const CommunityHelpGlossaryPage = lazy(() => import('./pages/community/help/glossary'));
const CommunityHelpSafetyPage = lazy(() => import('./pages/community/help/safety'));
const CommunityHelpReportBugPage = lazy(() => import('./pages/community/help/report-a-bug'));
const CommunityAnnouncementsPage = lazy(() => import('./pages/community/announcements'));
const CommunitySuggestionsPage = lazy(() => import('./pages/community/suggestions'));
const AstronomicalAccuracyPage = lazy(() => import('./pages/astronomical-accuracy'));
const TarotCardDetailPage = lazy(() => import('./pages/tarot/cards/[slug]'));
const MoonPhasesPage = lazy(() => import('./pages/moon/phases'));
const MoonEventPage = lazy(() => import('./pages/moon/[type]/[year]/[month]'));
const AstrologyIndexPage = lazy(() => import('./pages/astrology/index'));
const ZodiacSignPage = lazy(() => import('./pages/astrology/[sign]'));
const PlanetsPage = lazy(() => import('./pages/astrology/planets'));
const HousesPage = lazy(() => import('./pages/astrology/houses'));
const AspectsPage = lazy(() => import('./pages/astrology/aspects'));
const LiveSkyPage = lazy(() => import('./pages/astrology/live-sky'));
const CosmicConnectionsPage = lazy(() => import('./pages/astrology/cosmic-connections'));
const CelestialTimeMachinePage = lazy(() => import('./pages/astrology/celestial-time-machine'));
const RemindersPage = lazy(() => import('./pages/reminders'));
const AppStoreSubmissionPage = lazy(() => import('./pages/app-store-submission'));
const AppStoreScreenshotsPage = lazy(() => import('./pages/app-store-screenshots'));
const AppLaunchKitPage = lazy(() => import('./pages/app-launch-kit'));
const HoroscopePage = lazy(() => import('./pages/horoscope'));
const SignHoroscopePage = lazy(() => import('./pages/horoscope/[sign]'));
const LearnPage = lazy(() => import('./pages/learn/index'));
const FirstReading = lazy(() => import('./pages/learn/FirstReading'));
const AcademyTopicPage = lazy(() => import('./pages/learn/[topicSlug]/index'));
const AcademyLessonPage = lazy(() => import('./pages/learn/[topicSlug]/[lessonSlug]'));
const GuidesPage = lazy(() => import('./pages/seo-guides/index'));
const HowToReadYourBirthChartPage = lazy(() => import('./pages/seo-guides/how-to-read-your-birth-chart'));
const SunMoonRisingSignsPage = lazy(() => import('./pages/seo-guides/sun-moon-rising-signs-explained'));
const TwelveAstrologicalHousesPage = lazy(() => import('./pages/seo-guides/twelve-astrological-houses'));
const MoonSignMeaningPage = lazy(() => import('./pages/seo-guides/moon-sign-meaning'));
const HowToReadTarotPage = lazy(() => import('./pages/seo-guides/how-to-read-tarot-for-beginners'));
const ThreeCardTarotSpreadsPage = lazy(() => import('./pages/seo-guides/three-card-tarot-spreads'));
const MajorVsMinorArcanaPage = lazy(() => import('./pages/seo-guides/major-vs-minor-arcana'));
const EightMoonPhasesPage = lazy(() => import('./pages/seo-guides/eight-moon-phases-meaning'));
const NewMoonVsFullMoonPage = lazy(() => import('./pages/seo-guides/new-moon-vs-full-moon-rituals'));
const HowToUseMoonCalendarPage = lazy(() => import('./pages/seo-guides/how-to-use-a-moon-calendar'));
const WitchcraftForBeginnersPage = lazy(() => import('./pages/seo-guides/witchcraft-for-beginners'));
const HowToCreateGrimoirePage = lazy(() => import('./pages/seo-guides/how-to-create-a-grimoire'));
// TarotSharePage has a named loader export — use a module-level lazy wrapper
const TarotSharePage = lazy(() => import('./pages/tarot/share/[publicId]'));
const ExploreTopic = lazy(() => import('./pages/explore/topic'));
const CommunitySearchPage = lazy(() => import('./pages/community/search'));
const ExplorePage = lazy(() => import('./pages/explore/index'));

// Loader for tarot share page — dynamically imports the module to get the named loader export
const tarotShareLoader: RouteObject['loader'] = async (args) => {
  const mod = await import('./pages/tarot/share/[publicId]');
  return mod.loader!(args);
};

const NotFoundPage = ProdNotFoundPage;

// Suspense wrapper for lazy pages — provides a loading state while the chunk loads
function Lazy({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="flex items-center justify-center min-h-[60vh]"><div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>}>{children}</Suspense>;
}

export const routes: RouteObject[] = [
  { path: '/folklore', element: <Lazy><FolklorePage /></Lazy> },
  { path: '/folklore/:slug', loader: async ({ params }) => {
    const { folkloreEntries } = await import('./lib/folklore-data');
    if (!folkloreEntries.some(entry => entry.slug === params.slug)) throw new Response('Unknown folklore entry', { status: 404 });
    return null;
  }, element: <Lazy><FolklorePage /></Lazy>, errorElement: <ProdNotFoundPage /> },
  { path: '/explore/people', element: <Lazy><CommunityDiscoverPage /></Lazy> },
  { path: '/explore/topics/:topic', element: <Lazy><ExploreTopic /></Lazy> },
  {
    path: '/login',
    element: <Lazy><LoginPage /></Lazy>,
  },
  {
    path: '/signup',
    element: <Lazy><SignupPage /></Lazy>,
  },
  {
    path: '/forgot-password',
    element: <Lazy><ForgotPasswordPage /></Lazy>,
  },
  { path: '/you', element: <Lazy><YouPage /></Lazy> },
  {
    path: '/account',
    element: <Lazy><AccountPage /></Lazy>,
  },
  {
    path: '/account/profile',
    element: <Lazy><ProfileStudioPage /></Lazy>,
  },
  {
    path: '/account/privacy',
    element: <Lazy><PrivacySanctuaryPage /></Lazy>,
  },
  {
    path: '/account/edit-profile',
    element: <Lazy><EditProfilePage /></Lazy>,
  },
  {
    path: '/account/security',
    element: <Lazy><SecurityPage /></Lazy>,
  },
  {
    path: '/account/astrology',
    element: <Lazy><AstrologySettingsPage /></Lazy>,
  },
  {
    path: '/account/sensory',
    element: <Lazy><SensoryPage /></Lazy>,
  },
  {
    path: '/account/accessibility',
    element: <Lazy><AccessibilityPage /></Lazy>,
  },
  {
    path: '/account/account-type',
    element: <Lazy><AccountTypePage /></Lazy>,
  },
  {
    path: '/sanctuary',
    element: <Lazy><SanctuaryPage /></Lazy>,
  },
  {
    path: '/spells',
    element: <Lazy><SpellsPage /></Lazy>,
  },
  {
    path: '/spells/submit',
    element: <Lazy><SubmitSpellPage /></Lazy>,
  },
  {
    path: '/spells/:slug',
    loader: async ({ params, context }) => {
      const slug = params.slug ?? '';
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug === 'submit') throw new Response('Spell not found', { status: 404 });
      if (typeof window !== 'undefined') return null; // normal client detail fetch
      const lookup = (context as unknown as {publicSpell?: (slug: string) => Promise<unknown>})?.publicSpell;
      if (!lookup) throw new Response('Spell library unavailable', {status: 503});
      const publicSpell = await lookup(slug);
      if (!publicSpell) throw new Response('Spell not found', {status: 404});
      return publicSpell;
    },
    errorElement: <ProdNotFoundPage />,
    element: <Lazy><SpellDetailPage /></Lazy>,
  },
  {
    path: '/admin/dashboard',
    element: <Lazy><AdminDashboardPage /></Lazy>,
  },
  {
    path: '/admin/applications',
    element: <Lazy><AdminApplicationsPage /></Lazy>,
  },
  {
    path: '/admin/moderator',
    element: <Lazy><AdminModeratorPage /></Lazy>,
  },
  {
    path: '/admin/community-admin',
    element: <Lazy><AdminCommunityAdminPage /></Lazy>,
  },
  {
    path: '/account/applications',
    element: <Lazy><MyApplicationsPage /></Lazy>,
  },
  {
    path: '/plus',
    element: <Lazy><PlusPage /></Lazy>,
  },
  {
    path: '/admin/spells',
    element: <Lazy><AdminSpellsPage /></Lazy>,
  },
  {
    path: '/admin/community',
    element: <Lazy><AdminCommunityPage /></Lazy>,
  },
  {
    path: '/admin/roles',
    element: <Lazy><AdminRolesPage /></Lazy>,
  },
  {
    path: '/admin/engagement',
    element: <Lazy><AdminEngagementPage /></Lazy>,
  },
  {
    path: '/admin/command-center',
    element: <Lazy><CommandCenterPage /></Lazy>,
  },
  {
    path: '/creator-application',
    element: <Lazy><CreatorApplicationPage /></Lazy>,
  },
  {
    path: '/grimoire',
    element: <Lazy><GrimoirePage /></Lazy>,
  },
  {
    path: '/explore',
    element: <Lazy><ExplorePage /></Lazy>,
  },
  {
    path: '/tarot',
    element: <Lazy><TarotPage /></Lazy>,
  },
  {
    path: '/moon-ritual',
    element: <Lazy><MoonRitualPage /></Lazy>,
  },
  {
    path: '/dashboard',
    element: <Lazy><DashboardPage /></Lazy>,
  },
  {
    path: '/timeline',
    element: <Lazy><TimelinePage /></Lazy>,
  },
  {
    path: '/calendar',
    element: <Lazy><CalendarPage /></Lazy>,
  },
  {
    path: '/shadow-work',
    element: <Lazy><ShadowWorkPage /></Lazy>,
  },
  {
    path: '/dream-symbols',
    element: <Lazy><DreamSymbolsPage /></Lazy>,
  },
  {
    path: '/dream-symbols/:slug',
    loader: async ({ params }) => {
      const { dreamSymbols } = await import('./lib/dream-symbols');
      if (!dreamSymbols.some(symbol => symbol.slug === params.slug)) {
        throw new Response('Unknown dream symbol', { status: 404 });
      }
      return null;
    },
    element: <Lazy><DreamSymbolsPage /></Lazy>,
    errorElement: <ProdNotFoundPage />,
  },
  {
    path: '/dream-journal',
    element: <Lazy><DreamJournalPage /></Lazy>,
  },
  {
    path: '/resources',
    element: <Lazy><ResourcesPage /></Lazy>,
  },
  {
    path: '/moon-calendar',
    element: <Lazy><MoonCalendarPage /></Lazy>,
  },
  {
    path: '/birth-chart',
    element: <Lazy><BirthChartPage /></Lazy>,
  },
  {
    path: '/about',
    element: <Lazy><AboutPage /></Lazy>,
  },
  {
    path: '/herbs',
    loader: async ({ context }) => {
      // Search engines need plain links to every entry. A failed lookup only drops that list.
      const lookup = (context as unknown as { publicHerbNames?: () => Promise<string[]> })?.publicHerbNames;
      return lookup ? lookup().catch(() => null) : null;
    },
    element: <Lazy><HerbsPage /></Lazy>,
  },
  {
    path: '/herbs/:slug',
    loader: async ({ params, context }) => {
      const slug = params.slug ?? '';
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Response('Herb not found', { status: 404 });
      if (typeof window !== 'undefined') {
        const response = await fetch('/api/herbs/page/' + slug);
        if (!response.ok) throw new Response('Herb not found', { status: response.status });
        return response.json();
      }
      const lookup = (context as unknown as { publicHerb?: (slug: string) => Promise<unknown> })?.publicHerb;
      if (!lookup) throw new Response('Herb library unavailable', { status: 503 });
      const entry = await lookup(slug);
      if (!entry) throw new Response('Herb not found', { status: 404 });
      return entry;
    },
    errorElement: <ProdNotFoundPage />,
    element: <Lazy><HerbPage /></Lazy>,
  },
  {
    path: '/command-center',
    element: <Lazy><HomePage /></Lazy>,
  },
  {
    path: '/',
    element: <Lazy><HomePage /></Lazy>,
  },
  { path: '/numerology', element: <Lazy><NumerologyPage /></Lazy> },
  { path: '/runes', element: <Lazy><RunesPage /></Lazy> },
  { path: '/compatibility', element: <Lazy><CompatibilityPage /></Lazy> },
  { path: '/u/spellful', element: <Navigate to="/u/spellbot" replace /> },
  { path: '/profile/:username', element: <Lazy><ProfilePage /></Lazy> },
  {
    path: '/u/:username',
    element: <Lazy><UserProfilePage /></Lazy>,
    loader: async ({ params, context }) => {
      // Only the first page load needs this, for link previews. The page loads the rest itself.
      if (typeof window !== 'undefined') return { seoProfile: null };
      try {
        const { publicProfilePreview: load } = context as unknown as { publicProfilePreview: typeof publicProfilePreview };
        return { seoProfile: await load(params.username ?? '') };
      } catch { return { seoProfile: null }; }
    },
  },
  { path: '/messages', element: <Lazy><MessagesPage /></Lazy> },
  { path: '/privacy', element: <Lazy><PrivacyPage /></Lazy> },
  { path: '/terms', element: <Lazy><TermsPage /></Lazy> },
  { path: '/community', element: <Lazy><CommunityPage /></Lazy> },
  // Static community paths MUST come before /community/:slug so React Router
  // does not match "new", "bookmarks", "notifications", "post", or "discover"
  // as a :slug param and render the wrong page.
  { path: '/community/new', element: <Lazy><CommunityNewPage /></Lazy> },
  { path: '/community/bookmarks', element: <Navigate replace to="/grimoire?saved=posts"/> },
  { path: '/community/notifications', element: <Lazy><CommunityNotificationsPage /></Lazy> },
  { path: '/community/notifications/:id', element: <Lazy><CommunityActivityUpdatePage /></Lazy> },
  { path: '/community/discuss/:source', element: <Lazy><DiscussionPage /></Lazy> },
  { path: '/community/discover', element: <Lazy><CommunityDiscoverPage /></Lazy> },
  { path: '/community/search', element: <Lazy><CommunitySearchPage /></Lazy> },
  { path: '/community/post/:id', element: <Lazy><CommunityPostPage /></Lazy>,
    loader: async ({ params, request, context }) => {
      const id = Number(params.id);
      if (!/^[1-9]\d*$/.test(params.id ?? '') || !Number.isSafeInteger(id)) return { preview: null };
      const origin = canonicalSiteOrigin(new URL(request.url).origin);
      const canonical = (/^https?:/.test(origin) && origin !== 'http://ssr' ? origin : SITE_URL) + '/community/post/' + id;
      try {
        if (typeof window === 'undefined') {
          const { publicPostThread: load } = context as unknown as { publicPostThread: typeof publicPostThread };
          const thread = await load(id);
          if (thread?.redirect) return redirect(thread.redirect);
          return thread ? { canonical, ...thread } : { preview: null };
        }
        const response = await fetch('/api/community/posts/' + id + '/link-preview', { signal: request.signal, cache: 'no-store' });
        if (response.ok) {
          const preview = await response.json();
          if (preview) return { canonical, preview };
        }
      } catch { /* Keep private or unavailable content out of the head and hydration data. */ }
      return { preview: null };
    },
  },
  { path: '/community/help/getting-started', element: <Lazy><CommunityHelpGettingStartedPage /></Lazy> },
  { path: '/community/help/faq', element: <Lazy><CommunityHelpFaqPage /></Lazy> },
  { path: '/community/help/glossary', element: <Lazy><CommunityHelpGlossaryPage /></Lazy> },
  { path: '/community/help/safety', element: <Lazy><CommunityHelpSafetyPage /></Lazy> },
  { path: '/community/help/report-a-bug', element: <Lazy><CommunityHelpReportBugPage /></Lazy> },
  { path: '/community/announcements', element: <Lazy><CommunityAnnouncementsPage /></Lazy> },
  { path: '/community/suggestions', element: <Lazy><CommunitySuggestionsPage /></Lazy> },
  { path: '/community/:slug', element: <Lazy><CommunityCategoryPage /></Lazy> },
  { path: '/creators', element: <Lazy><CreatorsPage /></Lazy> },
  { path: '/organizations', element: <Lazy><OrganizationsPage /></Lazy> },
  { path: '/circles', element: <Lazy><CirclesPage /></Lazy> },
  { path: '/astronomical-accuracy', element: <Lazy><AstronomicalAccuracyPage /></Lazy> },
  { path: '/tarot/cards/:slug', loader: async ({ params }) => {
    const { TAROT_CARDS, cardToSlug } = await import('./lib/tarot-data');
    if (!TAROT_CARDS.some(card => cardToSlug(card.name) === params.slug)) throw new Response('Card not found', { status: 404 });
    return null;
  }, errorElement: <ProdNotFoundPage />, element: <Lazy><TarotCardDetailPage /></Lazy> },
  { path: '/tarot/share/:publicId', element: <Lazy><TarotSharePage /></Lazy>, loader: tarotShareLoader },
  { path: '/moon/phases', element: <Lazy><MoonPhasesPage /></Lazy> },
  { path: '/moon/:type/:year/:month', loader: async ({ params }) => {
    const months = ['january','february','march','april','may','june','july','august','september','october','november','december'];
    const year = Number(params.year);
    const month = months.indexOf(params.month ?? '') + 1;
    if (!/^[0-9]{4}$/.test(params.year ?? '') || year < 1900 || year > 2100 || !month || !['full-moon','new-moon'].includes(params.type ?? '')) throw new Response('Moon event not found', {status: 404});
    if (params.type === 'full-moon') {
      const { generateFullMoonMoments } = await import('./lib/moon-phase-engine');
      if (!generateFullMoonMoments(year, year).some(event => event.month === month)) throw new Response('Moon event not found', {status: 404});
    }
    return null;
  }, errorElement: <ProdNotFoundPage />, element: <Lazy><MoonEventPage /></Lazy> },
  { path: '/astrology', element: <Lazy><AstrologyIndexPage /></Lazy> },
  { path: '/astrology/planets', element: <Lazy><PlanetsPage /></Lazy> },
  { path: '/astrology/houses', element: <Lazy><HousesPage /></Lazy> },
  { path: '/astrology/aspects', element: <Lazy><AspectsPage /></Lazy> },
  { path: '/astrology/live-sky', element: <Lazy><LiveSkyPage /></Lazy> },
  { path: '/astrology/cosmic-connections', element: <Lazy><CosmicConnectionsPage /></Lazy> },
  { path: '/astrology/celestial-time-machine', element: <Lazy><CelestialTimeMachinePage /></Lazy> },
  { path: '/astrology/:sign', loader: async ({ params }) => {
    const { ZODIAC_SIGNS } = await import('./lib/zodiac-data');
    if (!ZODIAC_SIGNS.some(sign => sign.slug === params.sign)) throw new Response('Sign not found', { status: 404 });
    return null;
  }, errorElement: <ProdNotFoundPage />, element: <Lazy><ZodiacSignPage /></Lazy> },
  { path: '/reminders', element: <Lazy><RemindersPage /></Lazy> },
  { path: '/app-store-submission', element: <Lazy><AppStoreSubmissionPage /></Lazy> },
  { path: '/app-store-screenshots', element: <Lazy><AppStoreScreenshotsPage /></Lazy> },
  { path: '/app-launch-kit', element: <Lazy><AppLaunchKitPage /></Lazy> },
  { path: '/horoscope', element: <Lazy><HoroscopePage /></Lazy> },
  { path: '/horoscope/:sign', loader: async ({ params }) => {
    const [{ parseSign }, { generateDailyHoroscope }, { horoscopeDate }] = await Promise.all([
      import('./lib/horoscope-share'), import('./lib/horoscope-engine'), import('./lib/horoscope-date')]);
    const sign = parseSign(params.sign);
    if (!sign || params.sign !== sign.toLowerCase()) throw new Response('Sign not found', { status: 404 });
    const zone = typeof window === 'undefined' ? 'UTC' : Intl.DateTimeFormat().resolvedOptions().timeZone;
    return generateDailyHoroscope(sign, horoscopeDate(new Date(), zone));
  }, errorElement: <ProdNotFoundPage />, element: <Lazy><SignHoroscopePage /></Lazy> },
  { path: '/witchtok', element: <Lazy><WitchTokPage /></Lazy> },
  { path: '/learn', element: <Lazy><LearnPage /></Lazy> },
  { path: '/learn/tarot/first-reading', element: <Lazy><FirstReading /></Lazy> },
  { path: '/learn/:topicSlug', loader: async ({ params }) => {
    const { getTopic } = await import('./lib/academy-data');
    if (!params.topicSlug || !getTopic(params.topicSlug)) throw new Response('Topic not found', { status: 404 });
    return null;
  }, errorElement: <ProdNotFoundPage />, element: <Lazy><AcademyTopicPage /></Lazy> },
  { path: '/learn/:topicSlug/:lessonSlug', loader: async ({ params }) => {
    const { getLesson } = await import('./lib/academy-data');
    if (!params.topicSlug || !params.lessonSlug || !getLesson(params.topicSlug, params.lessonSlug)) throw new Response('Lesson not found', { status: 404 });
    return null;
  }, errorElement: <ProdNotFoundPage />, element: <Lazy><AcademyLessonPage /></Lazy> },
  { path: '/seo-guides', element: <Lazy><GuidesPage /></Lazy> },
  { path: '/seo-guides/how-to-read-your-birth-chart', element: <Lazy><HowToReadYourBirthChartPage /></Lazy> },
  { path: '/seo-guides/sun-moon-rising-signs-explained', element: <Lazy><SunMoonRisingSignsPage /></Lazy> },
  { path: '/seo-guides/twelve-astrological-houses', element: <Lazy><TwelveAstrologicalHousesPage /></Lazy> },
  { path: '/seo-guides/moon-sign-meaning', element: <Lazy><MoonSignMeaningPage /></Lazy> },
  { path: '/seo-guides/how-to-read-tarot-for-beginners', element: <Lazy><HowToReadTarotPage /></Lazy> },
  { path: '/seo-guides/three-card-tarot-spreads', element: <Lazy><ThreeCardTarotSpreadsPage /></Lazy> },
  { path: '/seo-guides/major-vs-minor-arcana', element: <Lazy><MajorVsMinorArcanaPage /></Lazy> },
  { path: '/seo-guides/eight-moon-phases-meaning', element: <Lazy><EightMoonPhasesPage /></Lazy> },
  { path: '/seo-guides/new-moon-vs-full-moon-rituals', element: <Lazy><NewMoonVsFullMoonPage /></Lazy> },
  { path: '/seo-guides/how-to-use-a-moon-calendar', element: <Lazy><HowToUseMoonCalendarPage /></Lazy> },
  { path: '/seo-guides/witchcraft-for-beginners', element: <Lazy><WitchcraftForBeginnersPage /></Lazy> },
  { path: '/seo-guides/how-to-create-a-grimoire', element: <Lazy><HowToCreateGrimoirePage /></Lazy> },
  { path: '/unsubscribe', element: <Lazy><UnsubscribePage /></Lazy> },
  { path: '/email-preferences', element: <Lazy><EmailPreferencesPage /></Lazy> },
  {
    id: 'airo-not-found',
    path: '*',
    element: <NotFoundPage />,
  },
];

// Types for type-safe navigation
export type Path = '/' | '/birth-chart';

export type Params = Record<string, string | undefined>;
