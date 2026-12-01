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

export function shortSparkAge(date: Date) {
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return minutes + 'm';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h';
  if (minutes < 10080) return Math.floor(minutes / 1440) + 'd';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

export function SparkThreadAuthor({ author, edited }: { author: Author; edited?: boolean }) {
  const name = author.authorName || author.authorUsername || 'Member';
  const slug = author.authorUsername || (author.userId && '~' + author.userId);
  const date = new Date(author.createdAt);
  const identity = <>
    <div aria-hidden="true" className="spark-thread-avatar">
      <AvatarWithFrame userId={author.userId} src={author.authorImage} avatarPreset={author.authorPreset ?? undefined}
        frameKey={author.authorFrame ?? ''} fitContainer size={28} alt="" />
    </div>
    <span className="spark-author-name">
      <strong>{name}</strong>
      <OfficialAccountBadge official={author.authorOfficial} />
    </span>
    {author.authorUsername && <span className="spark-thread-handle">@{author.authorUsername}</span>}
  </>;
  return <div className="spark-thread-byline">
    {slug
      ? <FeedProfilePreview className="spark-thread-identity" slug={slug} name={name} official={author.authorOfficial}>{identity}</FeedProfilePreview>
      : <span className="spark-thread-identity">{identity}</span>}
    <span aria-hidden="true">·</span>
    <time dateTime={author.createdAt} title={date.toLocaleString()}>{shortSparkAge(date)}</time>
    {edited && <span>· edited</span>}
  </div>;
}
