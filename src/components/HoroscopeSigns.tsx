import { Link } from 'react-router';
import ZodiacIcon from '@/components/ZodiacIcon';
import { zodiacSigns, type ZodiacSign } from '@/lib/big-three-share';

/** Twelve links, one for each sign’s own page for today. */
export function HoroscopeSigns({ current }: { current: ZodiacSign | null }) {
  return (
    <nav aria-label="Choose a sign" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {zodiacSigns.map(sign => (
        <Link key={sign} to={'/horoscope/' + sign.toLowerCase()} aria-current={sign === current ? 'page' : undefined}
          className={'flex min-h-11 flex-col items-center gap-1 rounded-xl border bg-card px-2 py-3 text-sm text-foreground '
            + (sign === current ? 'border-primary' : 'border-border')}>
          <ZodiacIcon sign={sign} size={32} className="block" />
          {sign}
        </Link>
      ))}
    </nav>
  );
}
