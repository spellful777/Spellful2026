import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useHomeMoon } from '@/components/HomeMoonCycle';
import { CovenConversation } from '@/components/CovenConversation';
import { CommunityVoices } from '@/components/CommunityVoices';
import { MoonPoll } from '@/components/MoonPoll';
import { dailyTarotId } from '@/lib/daily-tarot';
import { moonGlyph } from '@/lib/moon-phase-engine';
import { cardThumb, getCardById, type TarotCard } from '@/lib/tarot-data';

/** What is live today: the card, the moon, the question, and what members said. */
export default function TodayStrip({ member, children }: { member?: string; children?: ReactNode } = {}) {
  const { data: sign } = useQuery({
    queryKey: ['home-sign', member], enabled: !!member, staleTime: 300_000, retry: 1,
    queryFn: async ({ signal }): Promise<string> => {
      const response = await fetch('/api/account/profile', { signal });
      if (!response.ok) throw Error('Profile unavailable');
      return (await response.json()).profile?.sunSign || '';
    },
  });
  const moon = useHomeMoon();
  // The card follows the visitor’s own calendar day, so it is chosen after the page loads.
  const [card, setCard] = useState<TarotCard>();
  useEffect(() => setCard(getCardById(dailyTarotId(new Date()))), []);
  const tile = 'flex min-h-20 items-center gap-3 rounded-2xl border border-primary/25 bg-card p-3 text-left';
  return <section aria-label="Today on Spellful" className={'mx-auto w-full max-w-2xl space-y-4 ' + (member ? '' : 'px-4 py-6')}>
    <div className="grid grid-cols-2 gap-3">
      <Link className={tile} to="/tarot?daily=1#reading">
        {card?.image && <img src={cardThumb(card)} alt="" width={36} height={64} className="h-16 w-9 object-contain" />}
        <span><span className="block text-xs text-primary">Today’s card</span><span className="font-heading text-lg leading-tight text-foreground">{card?.name ?? 'See the card'}</span></span></Link>
      <Link className={tile} to="/moon-calendar">
        <span aria-hidden="true" className="text-3xl">{moonGlyph(moon?.phaseName)}</span>
        <span><span className="block text-xs text-primary">Tonight’s moon</span><span className="font-heading text-lg leading-tight text-foreground">{moon?.phaseName ?? 'See the moon'}</span></span></Link>
      {member && <Link className={tile + ' col-span-2 !min-h-14'} to="/horoscope">
        <span aria-hidden="true" className="text-2xl">☉</span>
        <span><span className="block text-xs text-primary">Your horoscope</span><span className="font-heading text-lg leading-tight text-foreground">{sign ? sign + ' today' : 'Read today’s'}</span></span></Link>}
    </div>
    {children}
    {member ? <><CovenConversation source="daily" label="Daily question" inline answering /><MoonPoll /></>
      : <><MoonPoll /><CovenConversation source="daily" label="Daily question" inline answering /><CommunityVoices /></>}
  </section>;
}
