import { captionCues } from '@/lib/media-description';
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

function SparkVideo({ id, description, permalink }: SparkMedia & { permalink?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const poster = mediaSource(id, true);
  return <div className="mt-2">
    <div className={`relative aspect-video w-full overflow-hidden bg-black ${permalink ? 'rounded-2xl border border-border/70' : 'rounded-lg'}`}>
      {failed ? <p role="status" className="grid h-full place-items-center text-white">Video unavailable.</p>
        : playing ? <video autoPlay controls playsInline preload="metadata" poster={poster} src={sparkMediaPath(id)}
          aria-label="Post video" className="absolute inset-0 h-full w-full object-contain"
          onError={() => setFailed(true)} onLoadedMetadata={event => {
            const player = event.currentTarget;
            if (!description || !window.VTTCue || player.textTracks.length) return;
            const track = player.addTextTrack('captions', 'Author captions');
            for (const cue of captionCues(description, player.duration)) {
              track.addCue(new VTTCue(cue.start, cue.end, cue.text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')));
            }
            track.mode = 'showing';
          }}/> :
          <button type="button" aria-label="Play Post video" onClick={() => setPlaying(true)}
            className="absolute inset-0 h-full w-full focus-visible:outline focus-visible:outline-primary">
            <img src={poster} loading="lazy" alt="" className="h-full w-full object-contain" />
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid size-12 place-items-center rounded-full bg-black/75 text-white"><Play aria-hidden="true" className="size-5 fill-current" /></span>
            </span>
          </button>}
    </div>
    {description && <details><summary className="cursor-pointer py-2 text-sm">Transcript</summary>
      <p className="whitespace-pre-wrap break-words">{description}</p></details>}
  </div>;
}

function Photo({ media, label }: {media: SparkMedia; label: string}) {
  const [failed, setFailed] = useState(false);
  return failed ? <p className="grid aspect-video place-items-center overflow-auto rounded-lg bg-muted p-2 text-sm" role="status">
      Photo unavailable. {media.description}</p>
    : <a href={sparkMediaPath(media.id)} target="_blank" rel="noopener noreferrer"
      aria-label={media.description ? label + '. ' + media.description : label} className="block aspect-video overflow-hidden rounded-lg bg-black/20">
      <img src={sparkMediaPath(media.id)} alt={media.description || ''} loading="lazy" decoding="async"
        onError={() => setFailed(true)} className="h-full w-full object-cover" />
    </a>;
}

export function PermalinkPhoto({ src, description, index = 0, count = 1, reply = false, lazy = false }: {
  src: string; description?: string; index?: number; count?: number; reply?: boolean; lazy?: boolean;
}) {
  const label = `${reply ? 'Reply' : 'Post'} photo ${index + 1}`;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const tile = count > 1;
  const frame = tile ? 'min-h-0 ' + (count === 3 && !index ? 'row-span-2' : '') : 'mt-2 rounded-2xl border border-border/70';
  if (failedSrc === src) return <p role="status" className={`grid place-items-center overflow-auto bg-muted p-2 text-sm ${frame}`}>
    Photo unavailable. {description}
  </p>;
  return <Dialog>
    <DialogTrigger aria-label={'Open ' + label + (description ? '. ' + description : '')}
      className={`block w-full min-w-0 overflow-hidden bg-black/20 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-primary ${frame}`}>
      <img src={src} alt={description || ''} loading={reply || lazy ? 'lazy' : 'eager'} referrerPolicy="no-referrer"
        decoding="async" onError={() => setFailedSrc(src)}
        className={`w-full ${tile ? 'h-full object-cover' : reply ? 'max-h-72 object-contain' : 'max-h-[68dvh] object-contain'}`} />
    </DialogTrigger>
    <DialogContent aria-describedby={undefined} overlayClassName="z-[10000]"
      className="z-[10001] w-fit max-w-[96vw] border-0 bg-transparent p-0 shadow-none [&>button]:grid [&>button]:size-11 [&>button]:place-items-center [&>button]:rounded-full [&>button]:bg-black/80 [&>button]:text-white [&>button]:opacity-100">
      <DialogTitle className="sr-only">{label}</DialogTitle>
      <img src={src} alt={description || label} onError={() => setFailedSrc(src)} referrerPolicy="no-referrer" className="max-h-[88dvh] max-w-[96vw] rounded-2xl object-contain" />
    </DialogContent>
  </Dialog>;
}

export function SparkMediaGallery({ media, reply = false, permalink = false, lazy = false }: {
  media?: SparkMedia[] | null; reply?: boolean; permalink?: boolean; lazy?: boolean;
}) {
  if (!media?.length) return null;
  if (media[0].kind === 'video') return <SparkVideo key={media[0].id} {...media[0]} permalink={permalink} />;
  if (permalink) {
    const photos = media.map(({ id, description }, index) =>
      <PermalinkPhoto key={id} src={mediaSource(id)} description={description} index={index} count={media.length} reply={reply} lazy={lazy} />);
    if (media.length === 1) return photos[0];
    const shape = media.length === 2 ? 'aspect-[2/1] grid-rows-1' : 'aspect-[4/3] grid-rows-2';
    return <div className={`mt-2 grid grid-cols-2 gap-0.5 overflow-hidden rounded-2xl border border-border/70 ${shape}`}>{photos}</div>;
  }
  return <div className={`mt-2 grid gap-1.5 ${media.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
    {media.map((item, index) => <Photo key={item.id} media={item} label={`Open ${reply ? 'reply' : 'Post'} photo ${index + 1}`} />)}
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
