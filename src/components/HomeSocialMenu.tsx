import { joinPath } from '@/lib/join-path';
import type { Ref } from 'react';
import { BookOpen, ChevronRight, Bell, Compass, Pencil, Star, User, Users, Search, Mail, Settings, Wand2, Crown } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import AvatarWithFrame from './AvatarWithFrame';
import CosmicPulse from './CosmicPulse';
import cosmicPulseWordmark from '@/assets/cosmic-pulse-wordmark.png';
import socialLogo from '@/assets/spellful-social.webp';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from './ui/dialog';
import { MoonCycleStrip, useHomeMoon } from './HomeMoonCycle';
import { moonGlyph } from '@/lib/moon-phase-engine';
import { useSession } from '@/lib/auth/auth-client';
import { staffTools } from '@/lib/staff-tools';
import { useSocialSummary } from '@/hooks/useSocialSummary';
import SparkItLink from '@/components/SparkItLink';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { COMMUNITY_CONNECTIONS, HOME_FEED, COMMUNITY_REQUESTS, COMMUNITY_FAVORITES, HOME_EXPLORE } from '@/lib/community-navigation';

function HomeMoonLink({ community = false }: { community?: boolean }) {
  const moon = useHomeMoon();
  const phase = moon?.phaseName;

  const contents = <>
      <span className="flex size-6 shrink-0 items-center justify-center text-xl leading-none" aria-hidden="true">{moonGlyph(phase ?? undefined)}</span>
      <span className="min-w-0 flex-1 font-semibold text-foreground">{phase ?? 'Moon calendar'}</span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  </>;
  const className = "home-social-surface coven-press flex min-h-11 items-center gap-2 rounded-lg px-3 py-1.5 text-sm focus-visible:outline focus-visible:outline-primary";
  if (!community) return <Link to="/moon-calendar" className={className}>{contents}</Link>;
  return <Dialog>
    <DialogTrigger asChild>
      <button type="button" className="home-social-surface coven-press flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left focus-visible:outline focus-visible:outline-primary">
        <span className="shrink-0 text-2xl" aria-hidden="true">{moonGlyph(phase)}</span>
        <span className="sr-only">Tonight’s moon, </span>
        <span className="min-w-0 font-heading text-base">{phase ?? 'Moon calendar'}</span>
        {moon && <span className="ml-auto hidden text-xs text-accent sm:inline">{moon.illumination}% illuminated</span>}
        <span className="sr-only">Open Cosmic Pulse</span>
        <ChevronRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
      </button>
    </DialogTrigger>
    <DialogContent className="max-h-[80dvh] overflow-auto">
      <DialogTitle className="min-w-0 pr-8">
        <img src={cosmicPulseWordmark} alt="Cosmic Pulse" width={832} height={107} className="block h-auto w-52 max-w-full" />
      </DialogTitle>
      <MoonCycleStrip moon={moon} />
      <CosmicPulse expanded />
    </DialogContent>
  </Dialog>;
}

export function SocialWordmark() {
  return <Link to="/" aria-label="Spellful Social — home" className="inline-flex min-h-11 items-center">
    <img src={socialLogo} alt="" width={146} height={65} className="h-11 w-auto object-contain" />
  </Link>;
}

interface HomeSocialMenuProps {
  visitor: boolean;
  username?: string | null;
  memberId?: string;
  image?: string | null;
  sparkRef?: Ref<HTMLAnchorElement>;
  floatingSpark?: boolean;
  community?: boolean;
  hideCommunityHeading?: boolean;
  compactHeader?: boolean;
}

export default function HomeSocialMenu({ visitor, username, memberId, image, sparkRef, floatingSpark, community, hideCommunityHeading, compactHeader }: HomeSocialMenuProps) {
  const pendingRequests = useSocialSummary(!visitor)?.pendingRequests ?? 0;
  const location = useLocation();
  const { session } = useSession();
  const staff = staffTools(session?.user);
  const slug = username || (memberId && '~' + memberId);
  const profile = slug ? '/u/' + encodeURIComponent(slug) : '/account/edit-profile';
  if (community) return <header className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <SocialWordmark />
      {!hideCommunityHeading && <h1 className="sr-only">Community</h1>}
      <div className="community-header-controls">
        <Link to={visitor ? '/community/search' : '/community/discover'} aria-label={visitor ? 'Search public posts' : 'Search people'}><Search size={17} aria-hidden="true" /><span className="sr-only sm:not-sr-only">Search</span></Link>
        {visitor ? <Link className="social-primary" to={joinPath(location.pathname + location.search)}>Join free</Link> : <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><button type="button" aria-label={pendingRequests ? `Activity, ${pendingRequests} pending Coven requests` : 'Activity'}>
              <Bell size={19} aria-hidden="true" /><span className="sr-only">Activity</span>
              {pendingRequests > 0 && <span className="social-count">{pendingRequests}</span>}
            </button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="home-social-menu [&_[role=menuitem]]:min-h-11">
              <DropdownMenuItem asChild><Link to="/community/notifications">Replies and mentions</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to={COMMUNITY_REQUESTS}>Coven requests</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to={COMMUNITY_CONNECTIONS}>My Coven</Link></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Link className="gold-mail-action" to="/messages" aria-label="Messages" title="Messages"><Mail size={20} aria-hidden="true" /></Link>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><button type="button" aria-label="My profile" title="My profile">
              <AvatarWithFrame size={30} src={image} alt="" />
            </button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="home-social-menu [&_[role=menuitem]]:min-h-11">
              <DropdownMenuItem asChild><Link to="/grimoire">My Grimoire</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/horoscope">Daily horoscope</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to={profile}><User aria-hidden="true" />View my profile</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/account/edit-profile"><Pencil aria-hidden="true" />Edit my profile</Link></DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><Link to="/account"><Settings aria-hidden="true" />Settings</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/account/account-type"><Wand2 aria-hidden="true" />Creator account</Link></DropdownMenuItem>
              {staff && <DropdownMenuItem asChild><Link to={staff.to}><Crown aria-hidden="true" />{staff.label}</Link></DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </>}
      </div>
    </div>
    {!compactHeader && <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1"><HomeMoonLink community /></div>
      <Link className="home-social-surface coven-press inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-medium text-primary" to="/grimoire">
        <BookOpen size={16} aria-hidden="true" />My Grimoire
      </Link>
    </div>}
  </header>;
  return (
    <header className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h1 className="sr-only md:not-sr-only md:font-heading md:text-3xl">{community ? 'Community' : 'Posts'}</h1>
        <Link to="/" aria-label="Spellful Home" className="home-brand relative inline-flex min-h-11 items-center rounded-sm focus-visible:outline focus-visible:outline-primary md:hidden">
          <img src="/assets/media/logo-official-white-8b86d830.png" alt="" width={82} height={44} className="block h-11 w-auto" />
        </Link>
        <div className="home-header-actions flex shrink-0 items-center gap-2.5">
          {visitor ? (
            <Link to={'/login?redirect=' + encodeURIComponent(HOME_FEED)} aria-label="Sign in to your Coven"
              className="inline-flex size-11 items-center justify-center rounded-md text-foreground focus-visible:outline focus-visible:outline-primary">
              <User className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ) : <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={pendingRequests > 0 ? `Social menu, ${pendingRequests} pending Coven requests` : 'Social menu'}
                className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-md text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                <User className="size-5" strokeWidth={1.75} aria-hidden="true" />
                {pendingRequests > 0 && (
                  <span aria-hidden="true" className="absolute right-0.5 top-0.5 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-background">
                    {pendingRequests}
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="home-social-menu w-52 [&_[role=menuitem]]:min-h-11 [&_[role=menuitem]:focus]:text-background">
              <DropdownMenuItem asChild><Link to={COMMUNITY_CONNECTIONS}><Users aria-hidden="true" />My Coven</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/community/discover"><Compass aria-hidden="true" />Find people</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to={HOME_EXPLORE}><Compass aria-hidden="true" />Explore</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to={COMMUNITY_REQUESTS}><Bell aria-hidden="true" />Coven requests</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to={COMMUNITY_FAVORITES}><Star aria-hidden="true" />Favorites</Link></DropdownMenuItem>
              <DropdownMenuSeparator />
              {username && <DropdownMenuItem asChild><Link to={profile}><User aria-hidden="true" />View my profile</Link></DropdownMenuItem>}
              <DropdownMenuItem asChild><Link to="/account/edit-profile"><Pencil aria-hidden="true" />{username ? 'Edit my profile' : 'Set up my profile'}</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/account"><Settings aria-hidden="true" />Settings</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/account/account-type"><Wand2 aria-hidden="true" />Creator account</Link></DropdownMenuItem>
              {staff && <DropdownMenuItem asChild><Link to={staff.to}><Crown aria-hidden="true" />{staff.label}</Link></DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>}
          <SparkItLink iconOnly linkRef={sparkRef} inactive={floatingSpark} />
        </div>
      </div>

      <HomeMoonLink />
    </header>
  );
}
