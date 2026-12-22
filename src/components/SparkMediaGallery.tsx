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

function SparkVideo({ id, description }: SparkMedia) {
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const poster = sparkMediaPath(id, true);
  return <div className="mt-2">
    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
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

export function SparkMediaGallery({ media, reply = false }: { media?: SparkMedia[] | null; reply?: boolean }) {
  if (!media?.length) return null;
  if (media[0].kind === 'video') return <SparkVideo key={media[0].id} {...media[0]} />;
  return <div className={`mt-2 grid gap-1.5 ${media.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
    {media.map((item, index) => <Photo key={item.id} media={item} label={`Open ${reply ? 'reply' : 'Post'} photo ${index + 1}`} />)}
  </div>;
}

export function OriginalSparkCard({ spark }: { spark?: OriginalSpark | null }) {
  if (!spark) return <p className="mt-2 text-sm text-muted-foreground">Original Post unavailable.</p>;
  if (spark.replyId) return <div className="mt-2 rounded-lg border border-border p-2">
    <strong>{spark.authorUsername ? <Link to={'/u/' + encodeURIComponent(spark.authorUsername)}>{spark.authorName || '@' + spark.authorUsername}<span className="ml-1 font-normal text-muted-foreground">@{spark.authorUsername}</span></Link> : spark.authorName || 'Member'}<OfficialAccountBadge official={spark.authorOfficial} /></strong>
    <small className="block">Replying to {spark.recipient ? '@' + spark.recipient : 'the original post'}</small>
    <CommunityPostBody html={spark.replyBody || ''}/>{spark.gifUrl && <ReplyGif url={spark.gifUrl} />}
    <SparkMediaGallery media={spark.sparkMedia} reply />
    <Link className="inline-flex min-h-11 items-center text-sm underline" to={sparkReplyPath(spark.id, spark.replyId)}>View original reply</Link>
  </div>;
  return <div className="mt-2 rounded-lg border border-border p-2">
    <Link to={`/community/post/${spark.id}`} className="block break-words text-sm hover:underline">
      <span className="font-semibold">{spark.authorName ?? 'Spellful member'}<OfficialAccountBadge official={spark.authorOfficial} /></span>
      {spark.title && <span className="mt-1 block">{spark.title}</span>}
      <span className="mt-1 block text-xs text-muted-foreground">View original Post</span>
    </Link>
    <SparkMediaGallery media={spark.sparkMedia} />
    {spark.sparkReading && <SparkReadingAttachment reading={spark.sparkReading} postId={spark.id} />}
    {spark.imageUrl && !spark.sparkMedia?.length && /^https:\/\//i.test(spark.imageUrl) &&
      (commentGifUrl(spark.imageUrl) ? <ReplyGif url={spark.imageUrl} className="post-gif" />
        : <img src={spark.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="mt-2 aspect-video w-full rounded-lg object-cover" />)}
  </div>;
}
