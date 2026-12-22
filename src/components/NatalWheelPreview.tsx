import { natalWheelSvg } from '@/lib/natal-wheel';
import type { SparkReading } from '@/lib/spark-reading';

export default function NatalWheelPreview({ reading, expanded = false }: { reading: Extract<SparkReading, { type: 'natal' }>; expanded?: boolean }) {
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(natalWheelSvg(reading));
  return <>
    <img src={src} alt="Natal chart wheel showing zodiac signs, houses, and planet placements"
      className={'mx-auto w-auto max-w-full ' + (expanded ? 'max-h-[65dvh]' : 'max-h-56')} />
    {expanded && <a href={src} download="spellful-natal-wheel.svg" className="inline-flex min-h-11 items-center text-xs text-primary">Download wheel</a>}
  </>;
}
