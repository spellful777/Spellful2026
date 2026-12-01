import { natalWheelSvg } from '@/lib/natal-wheel';
import type { SparkReading } from '@/lib/spark-reading';

export default function NatalWheelPreview({ reading }: { reading: Extract<SparkReading, { type: 'natal' }> }) {
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(natalWheelSvg(reading));
  return <img src={src} alt="Natal chart wheel showing zodiac signs, houses, and planet placements" className="mx-auto max-h-56 w-auto max-w-full" />;
}
