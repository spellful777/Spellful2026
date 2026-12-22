import { OfficialAccountBadge, officialAccountLabel } from './OfficialAccountBadge';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link } from 'react-router';
import * as HoverCard from '@radix-ui/react-hover-card';
import AvatarWithFrame from './AvatarWithFrame';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from './ui/sheet';

type Summary = {
  starterProfile?: boolean;
  authorOfficial?: boolean;
  name: string | null;
  username: string | null;
  image: string | null;
  avatarPreset: string | null;
  avatarFrame: string | null;
  bio: string | null;
  covenCount: number;
  followerCount: number;
  followingCount: number;
  inCoven: boolean;
  isOwn: boolean;
};

const touchMedia = '(hover: none), (pointer: coarse)';
function subscribeToTouch(change: () => void) {
  const media = window.matchMedia?.(touchMedia);
  media?.addEventListener('change', change);
  return () => media?.removeEventListener('change', change);
}

function ProfileDetails({ slug, href }: { slug: string; href: string }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch('/api/profile/' + encodeURIComponent(slug) + '?summary=1',
          { signal: controller.signal, cache: 'no-store' });
        if (!res.ok) throw Error();
        const profile: Summary = await res.json();
        if (!controller.signal.aborted) setSummary(profile);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [slug]);

  return <div className="feed-profile-details">
    {summary ? <>
      <div className="flex min-w-0 items-center gap-3">
        <AvatarWithFrame src={summary.image} avatarPreset={summary.avatarPreset ?? undefined}
          frameKey={summary.avatarFrame ?? ''} size={46} alt="" />
        <div className="min-w-0">
          <strong className="block break-words">
            {summary.name || summary.username || 'Member'}<OfficialAccountBadge official={summary.authorOfficial} />
          </strong>
          {summary.username && <span className="break-all text-sm text-muted-foreground">@{summary.username}</span>}
        </div>
      </div>
      {!summary.starterProfile && <dl className="flex flex-wrap gap-x-5 text-sm">
        <div className="flex items-baseline gap-1"><dt className="order-2">Coven</dt><dd className="font-semibold">{summary.covenCount.toLocaleString()}</dd></div>
        <div className="flex items-baseline gap-1"><dt className="order-2">{summary.followerCount === 1 ? 'Follower' : 'Followers'}</dt><dd className="font-semibold">{summary.followerCount.toLocaleString()}</dd></div>
        <div className="flex items-baseline gap-1"><dt className="order-2">Following</dt><dd className="font-semibold">{summary.followingCount?.toLocaleString() ?? '—'}</dd></div>
      </dl>}
      {summary.inCoven && <p className="text-sm text-primary">In your Coven</p>}
      {summary.bio && <p className="line-clamp-3 break-words text-sm">{summary.bio}</p>}
    </> : <p role="status" className="text-sm">{failed ? 'Profile preview unavailable.' : 'Loading profile…'}</p>}
    <div className="flex flex-wrap items-center gap-x-4">
      <Link to={href} className="social-primary">View profile</Link>
      {summary?.isOwn && <Link className="inline-flex min-h-11 items-center text-sm underline" to="/account/edit-profile">Edit my profile</Link>}
    </div>
  </div>;
}

export default function FeedProfilePreview({ slug, name, official, className, children }: {
  slug: string; name: string; official?: boolean; className?: string; children: ReactNode;
}) {
  const touch = useSyncExternalStore(subscribeToTouch, () => window.matchMedia?.(touchMedia)?.matches ?? false, () => false);
  const href = '/u/' + encodeURIComponent(slug);
  const details = <ProfileDetails key={slug} slug={slug} href={href} />;
  if (touch) return <Sheet>
    <SheetTrigger asChild>
      <button type="button" aria-label={'Preview ' + name + '’s profile' + (official === true ? ', ' + officialAccountLabel : '')} className={className}>{children}</button>
    </SheetTrigger>
    <SheetContent side="bottom" aria-describedby={undefined} className="feed-profile-sheet rounded-t-2xl">
      <SheetTitle className="sr-only">{name}’s profile</SheetTitle>
      {details}
    </SheetContent>
  </Sheet>;
  return <HoverCard.Root openDelay={250} closeDelay={180}>
    <HoverCard.Trigger asChild><Link className={className} to={href}>{children}</Link></HoverCard.Trigger>
    <HoverCard.Portal>
      <HoverCard.Content sideOffset={5} collisionPadding={12} align="start" className="feed-profile-card">
        {details}
      </HoverCard.Content>
    </HoverCard.Portal>
  </HoverCard.Root>;
}
