import {PeerAgreement} from '@/components/PeerAgreement';
import {connectMeasurement,viewDiscovery} from '@/lib/peer-activity';
import {connectPeerSafety} from '@/lib/peer-safety';
import { canonicalSiteOrigin } from '@/lib/og-meta';
import { useJsonLdSiteUrl } from '@/lib/json-ld-site-url-context';
import { Capacitor } from '@capacitor/core';
import { Helmet } from '@dr.pogodin/react-helmet';
import { useEffect, type ReactElement } from 'react';
import { ScrollRestoration, useLocation } from 'react-router';
import { useCovenPressGlow } from '@/hooks/useCovenPressGlow';
import { useSession } from '@/lib/auth/auth-client';
import { isWelcomeHome } from '@/lib/community-navigation';

import { SensoryProvider } from '@/lib/sensory';
import NativeSession from '@/components/NativeSession';
import HomepageSameAsJsonLd from '@/components/HomepageSameAsJsonLd';
import Footer from '@/layouts/parts/Footer';
import Header from '@/layouts/parts/Header';
import MobileBottomNav from '@/components/MobileBottomNav';
import HomeSocialMenu from '@/components/HomeSocialMenu';
import Website from '@/layouts/Website';
import Breadcrumbs from '@/components/Breadcrumbs';
import BackToTop from '@/components/BackToTop';
import RecentlyVisited, { useRecentPages } from '@/components/RecentlyVisited';
import MemberWalkthrough from '@/components/MemberWalkthrough';
import CovenAlertToast from '@/components/CovenAlertToast';
import HeldIntent from '@/components/HeldIntent';
import ProfileNudge from '@/components/ProfileNudge';
import { countVisit } from '@/lib/funnel';

/**
 * Root layout component that wraps all pages with consistent header and footer.
 *
 * To customize the header or footer, directly edit the Header.tsx and Footer.tsx
 * files in the layouts/parts directory.
 *
 * Site-wide <title> and <meta> live in the <Helmet> below. Individual pages can
 * override them by rendering their own <Helmet> — last-mounted wins.
 */
interface RootLayoutProps {
  children: ReactElement;
}

function RootLayoutInner({ children }: RootLayoutProps) {
  useRecentPages();
  useCovenPressGlow();
  const { session, isPending } = useSession();
  // On mobile, the header hides itself when logged in (hidden md:block).
  // Only apply top padding when the header is actually visible.
  const { pathname, search } = useLocation();
  const origin = canonicalSiteOrigin(useJsonLdSiteUrl());
  const path = pathname.replace(/\/+$/, '') || '/';
  // Public post previews only become canonical when their visibility check succeeds.
  const isPostThread = /^\/community\/post\/[^/]+$/.test(path);
  const defaultCanonical = !path.startsWith('/community/post/') && /^https?:/.test(origin);
  const viewerId = session?.user.id;
  useEffect(()=>viewerId ? connectMeasurement() : undefined,[viewerId]);
  useEffect(()=>viewDiscovery(path),[path]);
  useEffect(countVisit,[path]);
  useEffect(()=>viewerId ? connectPeerSafety(viewerId) : undefined,[viewerId]);
  // Register once after sign-in, even if the recipient never opens Messages.
  // The inbox surfaces any storage or device linking problem with a retry.
  useEffect(() => {
    if (!viewerId || isPending) return;
    void import('@/lib/dm-crypto').then(({ ensureMessagingKeys }) => ensureMessagingKeys(viewerId)).catch(() => {});
  }, [viewerId, isPending]);
  useEffect(() => {
    if (!viewerId || Capacitor.getPlatform() !== 'android') return;
    const recover = () => {
      if (document.visibilityState === 'visible') {
        void import('@/lib/storekit').then(({ retryUnfinishedPurchases }) => retryUnfinishedPurchases(viewerId)).catch(() => {});
      }
    };
    recover();
    document.addEventListener('visibilitychange', recover);
    return () => document.removeEventListener('visibilitychange', recover);
  }, [viewerId]);
  const socialPresence = pathname === '/community' || pathname === '/messages';
  useEffect(() => {
    if (!viewerId) return;
    const abort = new AbortController();
    function ping() {
      if (document.visibilityState !== 'visible') return;
      // Only the original social routes notify open conversations.
      const url = socialPresence ? '/api/presence' : '/api/presence?activity=1';
      void fetch(url, { method: 'POST', credentials: 'include', signal: abort.signal }).catch(() => {});
    }
    ping();
    const interval = window.setInterval(ping, 45_000);
    document.addEventListener('visibilitychange', ping);
    return () => {
      abort.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', ping);
    };
  }, [viewerId, socialPresence]);
  const welcomeHome = !session && isWelcomeHome(pathname, search);
  const communityHome = (pathname === '/' && !welcomeHome) || (pathname === '/community' && [null,'feed','following','friends','groups','forums'].includes(new URLSearchParams(search).get('view')));
  const exploreHome = pathname === '/explore';
  const messageInbox = path === '/messages';
  const activityInbox = path === '/community/notifications' || path.startsWith('/community/notifications/');
  const compactAppHeader = /^\/(?:explore|learn|herbs|numerology|account)(?:\/|$)/.test(path);
  // Tools share the community header on phones, and keep their breadcrumbs and footer.
  const toolPage = /^\/(?:tarot|birth-chart|moon-calendar|spells|runes|witchtok|horoscope|dream-symbols|folklore|resources|community\/discuss)(?:\/|$)/.test(path)
    // A forum: any single name under /community that isn’t one of its own pages.
    || /^\/community\/(?!(?:new|bookmarks|notifications|discover|search|post|help|announcements|suggestions)$)[^/]+$/.test(path);
  const hasFeedHeader = compactAppHeader || toolPage || communityHome || isPostThread || pathname === '/circles';
  const headerVisibleOnMobile = !hasFeedHeader && (isPending || !session);
  return (
    <SensoryProvider viewerId={viewerId}>
    <Website>
      {viewerId&&<PeerAgreement key={viewerId}/>}
      <Helmet>
        <title>Spellful — A Community for Witches</title>
        <meta name="description" content="Meet other witches and spiritual seekers. Share Sparks, join a circle and build your Coven." />
        {defaultCanonical && <link rel="canonical" href={origin + path} />}
        {/* Site-wide social defaults — individual pages override with their own <Helmet> */}
        <meta property="og:site_name" content="Spellful" />
        <meta property="og:image" content="https://spellful.com/airo-assets/images/pages/og-image" />
        {/* Image-specific dimensions and MIME types belong to the page that declares the image. */}
        <meta property="og:image:alt" content="Spellful logo" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:site" content="@spellful" />
        <meta name="twitter:image" content="https://spellful.com/airo-assets/images/pages/og-image" />
        <meta name="twitter:image:alt" content="Spellful logo" />
      </Helmet>
      <HomepageSameAsJsonLd />
      <ScrollRestoration />
      <Header hideOnMobile={hasFeedHeader} />
      {/* pt-16 md:pt-20 clears the fixed header (h-16 mobile / h-20 desktop).
          When logged in on mobile the header hides itself, so no top padding needed there.
          pb-16 on mobile so the fixed bottom nav never covers page content */}
      <div className={`${headerVisibleOnMobile ? 'pt-16' : ''} md:pt-20 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0`}>
        {(compactAppHeader || toolPage) && <div className="mx-auto max-w-2xl px-3 pt-2 md:hidden">
          <HomeSocialMenu community compactHeader hideCommunityHeading visitor={!viewerId} memberId={viewerId}
            username={(session?.user as {username?: string} | undefined)?.username} image={session?.user.image} />
        </div>}
        {!isPostThread && !messageInbox && (!hasFeedHeader || toolPage) && !activityInbox && !welcomeHome && pathname !== '/command-center' && <Breadcrumbs />}
        <NativeSession viewerId={viewerId}>{children}</NativeSession>
      </div>
      <>
        {!messageInbox && (communityHome || isPostThread || activityInbox || compactAppHeader ? <div className="hidden md:block"><Footer /></div> : <Footer />)}
        <MobileBottomNav />
        {!messageInbox && !isPostThread && !communityHome && !exploreHome && !compactAppHeader && !welcomeHome && <BackToTop />}
        {!messageInbox && !isPostThread && !communityHome && !activityInbox && !compactAppHeader && !welcomeHome && <RecentlyVisited />}
      </>
      {!isPending && viewerId && !['/signup', '/login'].includes(pathname.replace(/\/$/, '')) && (
        <MemberWalkthrough key={viewerId} memberId={viewerId}
          pending={'memberTourPending' in session.user && session.user.memberTourPending === true} />
      )}
      {!isPending && !['/signup', '/login'].includes(path) && <HeldIntent viewerId={viewerId} />}
      {!isPending && viewerId && !['/signup', '/login'].includes(path) && <ProfileNudge key={'nudge-' + viewerId} viewerId={viewerId} />}
      <CovenAlertToast />
    </Website>
    </SensoryProvider>
  );
}

export default function RootLayout({ children }: RootLayoutProps) {
  return <RootLayoutInner>{children}</RootLayoutInner>;
}
