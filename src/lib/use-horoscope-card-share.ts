import { useState } from 'react';
import type { DailyHoroscope } from './horoscope-engine';
import { shareHoroscopeCard, type CardPlatform, type CardShareResult } from './horoscope-card';

export function cardShareMessage({ outcome, linkCopied }: CardShareResult, platform: CardPlatform): string {
  if (outcome === 'cancelled') return '';
  if (outcome === 'tap-again') return 'Your card is ready. Tap once more to share it.';
  const saved = outcome === 'downloaded' ? 'Card saved. ' : '';
  if (!linkCopied) return saved + 'The link could not be copied. It is spellful.com/horoscope.';
  return saved + (platform === 'instagram' ? 'Link copied. Add it to your Story with a link sticker.' : 'Link copied, ready to paste.');
}

/** Shares the picture card and says what happened. `share` resolves to true when the card left the site. */
export function useHoroscopeCardShare(horoscope: DailyHoroscope) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const share = async (platform: CardPlatform): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setMessage('');
    try {
      const result = await shareHoroscopeCard(horoscope, platform);
      setMessage(cardShareMessage(result, platform));
      return result.outcome === 'shared' || result.outcome === 'downloaded';
    } catch {
      setMessage('Could not make the card. Please try again.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { busy, message: message || 'Instagram and TikTok get the picture. We copy the link for you too.', share };
}
