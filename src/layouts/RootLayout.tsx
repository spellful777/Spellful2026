import { canonicalSiteOrigin } from '@/lib/og-meta';
import { useJsonLdSiteUrl } from '@/lib/json-ld-site-url-context';
import { Capacitor } from '@capacitor/core';
import { Helmet } from '@dr.pogodin/react-helmet';
import { useEffect, type ReactElement } from 'react';
import { ScrollRestoration, useLocation } from 'react-router';
import { useCovenPressGlow } from '@/hooks/useCovenPressGlow';
import { useSession } from '@/lib/auth/auth-client';

import HomepageSameAsJsonLd from '@/components/HomepageSameAsJsonLd';
import Footer from '@/layouts/parts/Footer';
import Header from '@/layouts/parts/Header';
import MobileBottomNav from '@/components/MobileBottomNav';
import Website from '@/layouts/Website';
import Breadcrumbs from '@/components/Breadcrumbs';
import BackToTop from '@/components/BackToTop';
import RecentlyVisited, { useRecentPages } from '@/components/RecentlyVisited';
import MemberWalkthrough from '@/components/MemberWalkthrough';
import CovenAlertToast from '@/components/CovenAlertToast';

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
  const defaultCanonical = !path.startsWith('/community/post/') && /^https?:/.test(origin);
  const viewerId = session?.user.id;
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
  const feed = new URLSearchParams(search).get('feed');
  const communityHome = pathname === '/community' && [null,'feed','following','groups','forums'].includes(new URLSearchParams(search).get('view'));
  const exploreHome = pathname === '/explore';
  const hasFeedHeader = exploreHome || communityHome || (pathname === '/' && (feed === 'following' || feed === 'explore'));
  const headerVisibleOnMobile = !hasFeedHeader && (isPending || !session);
  return (
    <Website>
      <Helmet>
        <title>Spellful — Witchcraft, Tarot &amp; Intuitive Resources</title>
        <meta name="description" content="Spellful is your sacred space for witchcraft wisdom, tarot readings, moon rituals, birth charts, spells, and the Spellful Academy — free guided lessons in astrology, tarot, numerology, and more." />
        {defaultCanonical && <link rel="canonical" href={origin + path} />}
        {/* Site-wide social defaults — individual pages override with their own <Helmet> */}
        <meta property="og:site_name" content="Spellful" />
        <meta property="og:image" content="https://spellful.com/airo-assets/images/pages/og-image" />
        <meta property="og:image:secure_url" content="https://spellful.com/airo-assets/images/pages/og-image" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:type" content="image/png" />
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
      <div className={`${headerVisibleOnMobile ? 'pt-16' : ''} md:pt-20 pb-16 md:pb-0`}>
        {!communityHome && !exploreHome && <Breadcrumbs />}
        {children}
      </div>
      {communityHome ? <div className="hidden md:block"><Footer /></div> : <Footer />}
      <MobileBottomNav />
      {!communityHome && !exploreHome && <BackToTop />}
      {!communityHome && <RecentlyVisited />}
      {!isPending && viewerId && !['/signup', '/login'].includes(pathname.replace(/\/$/, '')) && (
        <MemberWalkthrough key={viewerId} memberId={viewerId}
          pending={'memberTourPending' in session.user && session.user.memberTourPending === true} />
      )}
      <CovenAlertToast />
    </Website>
  );
}

export default function RootLayout({ children }: RootLayoutProps) {
  return <RootLayoutInner>{children}</RootLayoutInner>;
}
