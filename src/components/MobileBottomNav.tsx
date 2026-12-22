import { tabFeedback } from './FeedRefresh';
import { Link, useLocation } from 'react-router';
import { useSession } from '@/lib/auth/auth-client';
import { useSocialSummary } from '@/hooks/useSocialSummary';
import { COMMUNITY_REQUESTS } from '@/lib/community-navigation';
import { mobileDestination, MEMBER_TABS } from '@/lib/mobile-navigation';

export default function MobileBottomNav() {
  const { session, isPending } = useSession();
  const { pathname, search } = useLocation();
  const summary = useSocialSummary(Boolean(session));
  const active = mobileDestination(pathname, search);

  return <nav onClick={tabFeedback} aria-label="Mobile bottom navigation" aria-hidden={isPending || undefined}
    data-home-palette={active === 'Home' || undefined}
    className="fixed inset-x-0 bottom-0 z-50 grid min-h-14 grid-cols-5 border-t border-primary/20 bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
    {!isPending && MEMBER_TABS.map(({ label, href, Icon, private: authRequired }) => {
      const destination = href;
      const selected = active === label;
      const badge = label === 'Coven' && session ? (summary?.pendingRequests ?? 0) : 0;
      return <div key={label} className="relative min-w-0">
      <Link to={authRequired && !session ? '/login?redirect=' + encodeURIComponent(href) : destination}
        aria-current={selected ? 'page' : undefined} aria-label={label}
        className={`relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 focus-visible:outline focus-visible:outline-primary ${selected ? 'text-primary' : 'text-accent'}`}>
        {selected && <span className="absolute left-1/2 top-0 h-0.5 w-8 -translate-x-1/2 rounded-full bg-primary" aria-hidden="true" />}
        <span className="relative">
          <Icon size={22} strokeWidth={1.6} aria-hidden="true" className={label === 'Post' ? 'rounded-md bg-primary p-0.5 text-primary-foreground' : undefined} />
        </span>
        <span className="text-[10px] font-medium leading-none">{label}</span>
      </Link>
      {badge > 0 && <Link to={COMMUNITY_REQUESTS} aria-label={`${badge} pending Coven requests`} className="absolute right-0 top-0 z-10 flex min-h-8 min-w-8 items-start justify-center pt-1 focus-visible:outline focus-visible:outline-primary">
        <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{badge > 99 ? '99+' : badge}</span>
      </Link>}
      </div>;
    })}
  </nav>;
}
