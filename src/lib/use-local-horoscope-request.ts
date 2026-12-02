import { useEffect, useState } from 'react';
import { deviceHoroscopeRequest } from './horoscope-date';

/** Refresh the request at local midnight, after travel, and when returning to the app. */
export function useLocalHoroscopeRequest() {
  const [request, setRequest] = useState(() => deviceHoroscopeRequest());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      clearTimeout(timer);
      const now = new Date();
      const next = deviceHoroscopeRequest(now);
      setRequest(previous => previous.date === next.date && previous.timeZone === next.timeZone
        ? previous : next);
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(check, Math.min(30_000, Math.max(100, midnight.getTime() - now.getTime() + 25)));
    };
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return request;
}
