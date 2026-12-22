import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { CommunityPostDetail } from '@/hooks/useCommunityPost';
import { getMoonPhase, moonGlyph } from '@/lib/moon-phase-engine';
import { topicPath } from '@/lib/spark-topics';
import AvatarWithFrame from './AvatarWithFrame';
import FeedProfilePreview from './FeedProfilePreview';
import FollowMember from './FollowMember';
import { OfficialAccountBadge } from './OfficialAccountBadge';

export function PermalinkAuthor({ post, children }: { post: CommunityPostDetail; children: ReactNode }) {
  const name = post.authorName || post.authorUsername || 'Member';
  return (
    <div className="post-author flex items-center gap-2">
      <FeedProfilePreview
        className="group flex min-w-0 flex-1 items-center gap-3 text-left"
        slug={post.authorUsername || '~' + post.userId}
        name={name}
        official={post.authorOfficial}
      >
        <div className="size-11 shrink-0">
          <AvatarWithFrame userId={post.userId} src={post.authorImage} avatarPreset={post.authorPreset ?? undefined}
            frameKey={post.authorFrame ?? ''} fitContainer size={44} alt="" />
        </div>
        <span className="min-w-0">
          <span className="flex items-center gap-1">
            <strong className="truncate text-base font-bold leading-tight group-hover:underline">{name}</strong>
            <OfficialAccountBadge official={post.authorOfficial} />
          </span>
          {post.authorUsername && <span className="block truncate text-sm text-muted-foreground">@{post.authorUsername}</span>}
        </span>
      </FeedProfilePreview>
      <FollowMember author={post.userId} name={name} />
      {children}
    </div>
  );
}

export function PermalinkMetadata({ post }: { post: CommunityPostDetail }) {
  // Render the same time on the server and during hydration, then use the reader's local zone.
  const [local, setLocal] = useState(false);
  useEffect(() => setLocal(true), []);
  const date = useMemo(() => new Date(post.createdAt), [post.createdAt]);
  const phase = useMemo(() => Number.isFinite(date.getTime()) ? getMoonPhase(date).phase : null, [date]);
  const timeZone = local ? undefined : 'UTC';
  const topic = post.sparkTopic || post.categoryName;
  const destination = post.sparkTopic ? topicPath(post.sparkTopic) : post.categorySlug ? '/community/' + post.categorySlug : null;
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] leading-5 text-muted-foreground">
      {phase && <>
        <time dateTime={post.createdAt} className="whitespace-nowrap">
          {date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })}
          {!local && ' UTC'} · {date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone })}
        </time>
        <span aria-hidden="true">·</span>
        <span className="whitespace-nowrap"><span aria-hidden="true">{moonGlyph(phase)}</span> {phase}</span>
      </>}
      {topic && destination && <>
        <span aria-hidden="true">·</span>
        <Link to={destination} className="text-accent hover:underline">#{topic.replace(/[\s#]+/g, '')}</Link>
      </>}
      {post.updatedAt !== post.createdAt && <span>· Edited</span>}
    </div>
  );
}
