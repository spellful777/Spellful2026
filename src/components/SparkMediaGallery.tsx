import { OfficialAccountBadge } from '@/components/OfficialAccountBadge';
import { CommunityPostBody } from './CommunityPostBody';
import { ReplyGif } from './ReplyGif';
import { commentGifUrl, sparkReplyPath } from '@/lib/spark-comments';
import { SparkReadingAttachment } from '@/components/SparkReadingAttachment';
import { useState } from 'react';
import { Link } from 'react-router';
import { Play } from 'lucide-react';
import { sparkMediaPath, type OriginalSpark, type SparkMedia } from '@/lib/spark-media';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

// Match the server's relative src on the web while keeping the iOS API origin.
function mediaSource(id: string, poster = false) {
  const url = sparkMediaPath(id, poster);
  return typeof window !== 'undefined' && url.startsWith(window.location.origin + '/')
    ? url.slice(window.location.origin.length)
    : url;
}

function SparkVideo({ id }: { id: string }) {
  const [playing, setPlaying] = useState(false);
  const poster = mediaSource(id, true);
  if (playing) return <video autoPlay controls playsInline preload="metadata" poster={poster} src={sparkMediaPath(id)} className="max-h-96 w-full rounded-lg bg-black" />;
  return (
    <button type="button" aria-label="Play Post video" onClick={() => setPlaying(true)} className="relative block w-full rounded-lg bg-black focus-visible:outline focus-visible:outline-primary">
      <img src={poster} loading="lazy" alt="" className="aspect-video w-full rounded-lg object-contain" />
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid size-12 place-items-center rounded-full bg-black/75 text-white"><Play aria-hidden="true" className="size-5 fill-current" /></span>
      </span>
    </button>
  );
}

export function PermalinkPhoto({ src, index = 0, count = 1, reply = false }: {
  src: string; index?: number; count?: number; reply?: boolean;
}) {
  const label = `${reply ? 'Reply' : 'Post'} photo ${index + 1}`;
  const tile = count > 1;
  return <Dialog>
    <DialogTrigger aria-label={'Open ' + label}
      className={`block w-full min-w-0 overflow-hidden bg-black/20 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-primary ${
        tile ? 'min-h-0 ' + (count === 3 && !index ? 'row-span-2' : '') : 'mt-2 rounded-2xl border border-border/70'
      }`}>
      <img src={src} alt="" loading={reply ? 'lazy' : 'eager'} referrerPolicy="no-referrer"
        className={`w-full ${tile ? 'h-full object-cover' : reply ? 'max-h-72 object-contain' : 'max-h-[68dvh] object-contain'}`} />
    </DialogTrigger>
    <DialogContent aria-describedby={undefined} overlayClassName="z-[10000]"
      className="z-[10001] w-fit max-w-[96vw] border-0 bg-transparent p-0 shadow-none [&>button]:grid [&>button]:size-11 [&>button]:place-items-center [&>button]:rounded-full [&>button]:bg-black/80 [&>button]:text-white [&>button]:opacity-100">
      <DialogTitle className="sr-only">{label}</DialogTitle>
      <img src={src} alt={label} referrerPolicy="no-referrer" className="max-h-[88dvh] max-w-[96vw] rounded-2xl object-contain" />
    </DialogContent>
  </Dialog>;
}

export function SparkMediaGallery({ media, reply = false, permalink = false }: {
  media?: SparkMedia[] | null; reply?: boolean; permalink?: boolean;
}) {
  if (!media?.length) return null;
  if (media[0].kind === 'video') return <div className={permalink ? 'mt-2 overflow-hidden rounded-2xl border border-border/70' : 'mt-2'}>
    <SparkVideo key={media[0].id} id={media[0].id} />
  </div>;
  if (permalink) {
    const photos = media.map(({ id }, index) =>
      <PermalinkPhoto key={id} src={mediaSource(id)} index={index} count={media.length} reply={reply} />);
    if (media.length === 1) return photos[0];
    const shape = media.length === 2 ? 'aspect-[2/1] grid-rows-1' : 'aspect-[4/3] grid-rows-2';
    return <div className={`mt-2 grid grid-cols-2 gap-0.5 overflow-hidden rounded-2xl border border-border/70 ${shape}`}>{photos}</div>;
  }
  return <div className={`mt-2 grid gap-1.5 ${media.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
    {media.map(({ id }, index) => <a key={id} href={sparkMediaPath(id)} target="_blank" rel="noopener noreferrer"
      aria-label={`Open ${reply ? 'reply' : 'Post'} photo ${index + 1}`} className="block overflow-hidden rounded-lg bg-black/20">
      <img src={sparkMediaPath(id)} alt="" loading="lazy" className="aspect-video w-full object-cover" />
    </a>)}
  </div>;
}

export function OriginalSparkCard({ spark, permalink = false }: { spark?: OriginalSpark | null; permalink?: boolean }) {
  if (!spark) return <p className="mt-2 text-sm text-muted-foreground">Original Post unavailable.</p>;
  const frame = permalink ? 'mt-2 rounded-2xl border border-border/70 p-3' : 'mt-2 rounded-lg border border-border p-2';
  if (spark.replyId) return <div className={frame}>
    <strong>{spark.authorUsername ? <Link to={'/u/' + encodeURIComponent(spark.authorUsername)}>{spark.authorName || '@' + spark.authorUsername}<span className="ml-1 font-normal text-muted-foreground">@{spark.authorUsername}</span></Link> : spark.authorName || 'Member'}<OfficialAccountBadge official={spark.authorOfficial} /></strong>
    <small className="block">Replying to {spark.recipient ? '@' + spark.recipient : 'the original post'}</small>
    <CommunityPostBody html={spark.replyBody || ''} permalink={permalink && 'reply'} />{spark.gifUrl && <ReplyGif url={spark.gifUrl} />}
    <SparkMediaGallery media={spark.sparkMedia} reply permalink={permalink} />
    <Link className="inline-flex min-h-11 items-center text-sm underline" to={sparkReplyPath(spark.id, spark.replyId)}>View original reply</Link>
  </div>;
  return <div className={frame}>
    <Link to={`/community/post/${spark.id}`} className="block break-words text-sm hover:underline">
      <span className="font-semibold">{spark.authorName ?? 'Spellful member'}<OfficialAccountBadge official={spark.authorOfficial} /></span>
      {spark.title && <span className="mt-1 block">{spark.title}</span>}
      <span className="mt-1 block text-xs text-muted-foreground">View original Post</span>
    </Link>
    <SparkMediaGallery media={spark.sparkMedia} permalink={permalink} />
    {spark.sparkReading && <SparkReadingAttachment reading={spark.sparkReading} postId={spark.id} />}
    {spark.imageUrl && !spark.sparkMedia?.length && /^https:\/\//i.test(spark.imageUrl) &&
      (commentGifUrl(spark.imageUrl) ? <ReplyGif url={spark.imageUrl} className="post-gif" />
        : permalink ? <PermalinkPhoto src={spark.imageUrl} />
        : <img src={spark.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="mt-2 aspect-video w-full rounded-lg object-cover" />)}
  </div>;
}
