import { useState } from 'react';
import type { DailyHoroscope } from './horoscope-engine';
import { shareHoroscopeCard } from './horoscope-card';

/** Shares the picture card and says what happened. `share` resolves to true once the menu can close. */
export function useHoroscopeCardShare(horoscope: DailyHoroscope) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const share = async (): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setMessage('');
    try {
      const result = await shareHoroscopeCard(horoscope);
      if (result === 'downloaded') setMessage('Card saved. Add it to your post in the app.');
      if (result === 'tap-again') setMessage('Your card is ready. Tap once more to share it.');
      return result === 'shared';
    } catch {
      setMessage('Could not make the card. Please try again.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { busy, message, share };
}
