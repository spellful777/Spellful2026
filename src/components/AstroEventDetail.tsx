import ZodiacIcon from '@/components/ZodiacIcon';
import type { AstroEvent } from '@/lib/astro-feed';

export default function AstroEventDetail({ event }: { event: AstroEvent }) {
  return <>{event.zodiacSign && <ZodiacIcon sign={event.zodiacSign} size={18} className="mr-1 inline-block align-text-bottom" />}{event.detail}</>;
}
