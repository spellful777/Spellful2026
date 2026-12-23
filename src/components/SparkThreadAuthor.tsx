import { OfficialAccountBadge } from '@/components/OfficialAccountBadge';
import FeedProfilePreview from './FeedProfilePreview';
import AvatarWithFrame from './AvatarWithFrame';

type Author = {
  userId?: string;
  authorName: string | null;
  authorOfficial?: boolean;
  authorUsername: string | null;
  authorImage: string | null;
  authorFrame?: string | null;
  authorPreset?: string | null;
  createdAt: string;
};

export function shortSparkAge(date: Date, relative = false) {
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return minutes + 'm';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h';
  if (minutes < 10080) return Math.floor(minutes / 1440) + 'd';
  if (relative) return Math.floor(minutes / 10080) + 'w';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

export function SparkThreadAuthor({ author, edited, permalinkReply, postRow }: { author: Author; edited?: boolean; permalinkReply?: boolean; postRow?: boolean }) {
  const name = author.authorName || author.authorUsername || 'Member';
  const slug = author.authorUsername || (author.userId && '~' + author.userId);
  const date = new Date(author.createdAt);
  const unified = permalinkReply || postRow;
  const profileClass = unified ? 'flex min-w-0 items-center gap-1.5 text-left hover:underline' : 'spark-thread-identity';
  const identity = <>
    <div aria-hidden="true" className={unified ? (postRow ? 'unified-post-avatar' : 'absolute left-4 top-3 size-9') : 'spark-thread-avatar'}>
      <AvatarWithFrame userId={author.userId} src={author.authorImage} avatarPreset={author.authorPreset ?? undefined}
        frameKey={author.authorFrame ?? ''} fitContainer size={postRow ? 40 : 36} alt="" />
    </div>
    <span className={unified ? 'spark-author-name text-sm text-foreground [&>strong]:truncate' : 'spark-author-name'}>
      <strong>{name}</strong>
      <OfficialAccountBadge official={author.authorOfficial} />
    </span>
    {author.authorUsername && <span className={unified ? 'min-w-0 truncate font-normal text-muted-foreground' : 'spark-thread-handle'}>@{author.authorUsername}</span>}
  </>;
  return <div className={unified ? 'unified-author-line flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-muted-foreground' : 'spark-thread-byline'}>
    {slug
      ? <FeedProfilePreview className={profileClass} slug={slug} name={name} official={author.authorOfficial}>{identity}</FeedProfilePreview>
      : <span className={profileClass}>{identity}</span>}
    {Number.isFinite(date.getTime()) && <>
      <span aria-hidden="true">·</span>
      <time suppressHydrationWarning={unified} dateTime={author.createdAt} title={date.toLocaleString()}>
        {shortSparkAge(date)}
      </time>
    </>}
    {edited && <span>· edited</span>}
  </div>;
}
