import { OfficialAccountBadge } from '@/components/OfficialAccountBadge';
import { Link } from 'react-router';
import { shortSparkAge } from '@/components/SparkThreadAuthor';
import FeedProfilePreview from './FeedProfilePreview';
import AvatarWithFrame from '@/components/AvatarWithFrame';

export type SparkAuthor = {
  authorName: string | null;
  authorOfficial?: boolean;
  authorUsername: string | null;
  authorImage: string | null;
  authorFrame?: string | null;
  audience?: string | null;
  authorPreset?: string | null;
  userId?: string;
};

export function SparkByline({ author, createdAt, stacked = false, community }: { author: SparkAuthor; createdAt: string | null; stacked?: boolean; community?: {slug:string; name:string} }) {
  const name = author.authorName || author.authorUsername || 'Member';
  const slug = author.authorUsername || (author.userId && '~' + author.userId);
  const date = createdAt ? new Date(createdAt) : null;
  const validDate = date && Number.isFinite(date.getTime());
  const identity = <>
    <AvatarWithFrame userId={author.userId} src={author.authorImage} avatarPreset={author.authorPreset ?? undefined}
      frameKey={author.authorFrame ?? ''} size={36} alt="" className="spark-byline-avatar"/>
    <span className="spark-author-name">
      <strong>{name}</strong>
      <OfficialAccountBadge official={author.authorOfficial} />
    </span>
  </>;
  return <div className="spark-byline feed-byline">
    {slug ? <FeedProfilePreview slug={slug} name={name} official={author.authorOfficial} className="spark-byline-author">{identity}</FeedProfilePreview>
      : <span className="spark-byline-author">{identity}</span>}
    <div className="feed-author-line">
      {community && <Link className="feed-forum" to={'/community/' + community.slug}>› {community.name}</Link>}
      {validDate && <time dateTime={date.toISOString()} title={date.toLocaleString()}>{shortSparkAge(date)}</time>}
      {author.audience === 'coven' && <small>Coven only</small>}
      {!stacked && author.authorUsername && <span className="spark-byline-handle">@{author.authorUsername}</span>}
    </div>
  </div>;
}
