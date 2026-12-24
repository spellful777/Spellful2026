import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useHomeMoon } from '@/components/HomeMoonCycle';
import { CovenConversation } from '@/components/CovenConversation';
import { CommunityVoices } from '@/components/CommunityVoices';
import { MoonPoll } from '@/components/MoonPoll';
import { dailyTarotId } from '@/lib/daily-tarot';
import { moonGlyph } from '@/lib/moon-phase-engine';
import { getCardById, type TarotCard } from '@/lib/tarot-data';

/** What is live today: the card, the moon, the question, and what members said. */
export default function TodayStrip() {
  const moon = useHomeMoon();
  // The card follows the visitor’s own calendar day, so it is chosen after the page loads.
  const [card, setCard] = useState<TarotCard>();
  useEffect(() => setCard(getCardById(dailyTarotId(new Date()))), []);
  const tile = 'flex min-h-20 items-center gap-3 rounded-2xl border border-primary/25 bg-card p-3 text-left';
  return <section aria-label="Today on Spellful" className="mx-auto w-full max-w-2xl space-y-4 px-4 py-6">
    <div className="grid grid-cols-2 gap-3">
      <Link className={tile} to="/tarot?daily=1#reading">
        {card?.image && <img src={card.image} alt="" width={36} height={64} className="h-16 w-9 object-contain" />}
        <span><span className="block text-xs text-primary">Today’s card</span><span className="font-heading text-lg leading-tight text-foreground">{card?.name ?? 'See the card'}</span></span></Link>
      <Link className={tile} to="/moon-calendar">
        <span aria-hidden="true" className="text-3xl">{moonGlyph(moon?.phaseName)}</span>
        <span><span className="block text-xs text-primary">Tonight’s moon</span><span className="font-heading text-lg leading-tight text-foreground">{moon?.phaseName ?? 'See the moon'}</span></span></Link>
    </div>
    <MoonPoll />
    <CovenConversation source="daily" label="Daily question" inline answering />
    <CommunityVoices />
  </section>;
}
