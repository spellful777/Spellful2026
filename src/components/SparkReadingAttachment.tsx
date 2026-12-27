import { cardThumb } from '@/lib/tarot-data';
import { Link } from 'react-router';
import { resourceTopic } from '@/lib/feed-resource';
import { lazy, Suspense, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { MEANINGS } from '@/lib/number-meanings';
import { ALL_RUNES, SPREADS } from '@/lib/rune-data';
import { PLANET_INTERPRETATIONS } from '@/lib/astro-interpretations';
import { planetMeaning } from '@/lib/placement-meanings';
import { projectTarot } from '@/lib/shared-reading';
import { parseSparkReading, type SparkReading } from '@/lib/spark-reading';

import { comparisonWheelSvg } from '@/lib/comparison-wheel';

const NatalWheelPreview = lazy(() => import('./NatalWheelPreview'));

type ReadingProps = { reading: SparkReading; postId?: number };

export function SparkReadingAttachment({ reading, postId }: ReadingProps) {
  const [open, setOpen] = useState(false);
  const approved = parseSparkReading(reading);
  if (!approved) return <p className="text-sm text-muted-foreground">Shared result unavailable.</p>;
  if (!postId || approved.type === 'resource') return <ReadingCard reading={approved} postId={postId} />;
  return <>
    <div className="relative">
      <ReadingCard reading={approved} postId={postId} />
      <button type="button" aria-label="Open shared reading preview" onClick={() => setOpen(true)}
        className="absolute inset-0 min-h-11 w-full rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" />
    </div>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] overflow-auto">
      <DialogTitle>Shared reading</DialogTitle>
      <DialogDescription className="sr-only">The result shared with this post.</DialogDescription>
      <ReadingCard reading={approved} postId={postId} expanded />
    </DialogContent></Dialog>
  </>;
}

function ReadingCard({ reading, postId, expanded }: ReadingProps & { expanded?: boolean }) {
  if (reading.type === 'resource') {
    const topic = resourceTopic(reading.path);
    if (!topic) return null;
    return <figure className="my-2 min-w-0 rounded-lg border border-border bg-background/60 p-3">
      <figcaption className="text-xs text-muted-foreground">Spellful library · {topic}</figcaption>
      <p className="my-1 break-words font-heading text-lg">{reading.title}</p>
      {postId ? <Link className="inline-flex min-h-11 items-center text-sm text-primary underline" to={reading.path}>Explore this resource →</Link>
        : <p className="text-xs text-muted-foreground">Links to {reading.path}</p>}
    </figure>;
  }
  if (reading.type === 'runes') {
    const spread = SPREADS.find(s => s.id === reading.spread);
    return <figure className="number-reading"><figcaption>Rune pull · {spread?.name}</figcaption><ol>
      {reading.stones.map((stone,i) => {
        const rune = ALL_RUNES.find(r => r.symbol === stone.symbol);
        return rune && <li key={stone.symbol}><b>{rune.symbol} {rune.name}{stone.reversed ? ' · Reversed' : ''}</b>
          <small className="block">{spread?.positions[i]}</small><p>{stone.reversed ? rune.shadow : rune.keywords.join(' · ')}</p></li>;
      })}</ol></figure>;
  }
  if (reading.type === 'planet') return <figure className="number-reading"><figcaption>Astrology · {PLANET_INTERPRETATIONS[reading.planet].title} in {reading.sign}</figcaption>
    <p>{planetMeaning(reading.planet, reading.sign)}</p></figure>;
  if (reading.type === 'numerology') return <figure className="number-reading">
    <figcaption>Numerology · {reading.label}</figcaption><strong>{reading.number}</strong><p>{MEANINGS[reading.number]?.archetype} · {MEANINGS[reading.number]?.keywords.join(' · ')}</p></figure>;
  if (reading.type === 'horoscope') {
    return <figure className="my-2 min-w-0 rounded-lg border border-border bg-background/60 p-3" aria-label="Shared horoscope">
      <figcaption className="text-xs text-muted-foreground">
        {reading.sign} · <time dateTime={reading.date}>{reading.date}</time>
      </figcaption>
      <p className="my-1 break-words font-heading text-lg text-foreground">{reading.headline}</p>
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{reading.body}</p>
    </figure>;
  }
  if (reading.type === 'synastry') {
    return <figure className="my-2 rounded-lg border border-border bg-background/60 p-3 text-center">
      <figcaption className="font-heading">{reading.mode === 'romantic' ? 'Romantic' : 'Friendship'} compatibility chart</figcaption>
      <img src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(comparisonWheelSvg(reading))}
        alt="Two natal charts on one zodiac wheel" width="360" height="360" className="mx-auto my-2 h-auto w-full max-w-64" />
      <p className="text-sm text-muted-foreground">Person A · inner gold ring. Person B · outer lavender ring.</p>
    </figure>;
  }
  if (reading.type === 'natal') {
    return <figure className="my-2 rounded-lg border border-border bg-background/60 p-2 text-center">
      <figcaption className="text-sm font-medium">Natal chart wheel</figcaption>
      <Suspense fallback={<p role="status" className="text-xs">Drawing chart…</p>}>
        <NatalWheelPreview reading={reading} expanded={!!expanded} />
      </Suspense>
    </figure>;
  }
  const cards = projectTarot(reading);
  if (!cards) return null;
  return <figure className="my-2 rounded-lg border border-border bg-background/60 p-2">
    <figcaption className="mb-2 text-sm font-medium">Tarot spread</figcaption>
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {cards.map((card, index) => <li key={index} className="min-w-0 rounded border border-border p-2 text-xs">
        {card.image && <img src={cardThumb(card)} alt="" loading="lazy" className={'mx-auto mb-1 h-24 w-auto max-w-full rounded object-contain ' + (card.reversed ? 'rotate-180' : '')} />}
        <strong className="block">{card.name}</strong>
        {card.position && <span className="block text-muted-foreground">{card.position}</span>}
        {card.reversed && <span className="block text-primary">Reversed</span>}
        {card.interpretation && <p className="mt-1 break-words">{card.interpretation}</p>}
      </li>)}
    </ol>
  </figure>;
}
