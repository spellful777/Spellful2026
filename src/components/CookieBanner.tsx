import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { analyticsKey, readAnalyticsChoice, setAnalyticsEnabled, websiteOnly } from '@/lib/web-analytics';

export default function CookieBanner() {
  const [show, setShow] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!websiteOnly()) return;
    function sync() {
      const choice = readAnalyticsChoice();
      setAnalyticsEnabled(choice === true);
      setShow(choice === undefined);
    }
    function storage(event: StorageEvent) {
      if (event.key === analyticsKey || event.key === null) sync();
    }
    window.revokeAnalyticsConsent = () => {
      try { localStorage.removeItem(analyticsKey); } catch { /* Disable this session too. */ }
      setAnalyticsEnabled(false);
      setShow(true);
    };
    window.addEventListener('storage', storage);
    sync();
    return () => {
      window.removeEventListener('storage', storage);
      delete window.revokeAnalyticsConsent;
      window._allowCT = false;
    };
  }, []);

  function save(analytics: boolean) {
    try {
      localStorage.setItem(analyticsKey, JSON.stringify({ analytics, timestamp: Date.now() }));
    } catch {
      setAnalyticsEnabled(false);
      if (analytics) { setError(true); return; }
    }
    setAnalyticsEnabled(analytics);
    setShow(false);
  }

  if (!show) return null;
  return (
    <section className="fixed inset-x-0 bottom-0 z-50 border-t bg-card text-card-foreground shadow-lg"
      aria-label="Website analytics" aria-describedby="cookie-banner-description" data-airo-non-editable>
      <div className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <h2 className="mb-1 font-semibold">Optional website analytics</h2>
          <p id="cookie-banner-description" className="text-sm text-muted-foreground">
            We use essential cookies for sign-in. May we use Airo to count selected public page visits and Spellful to measure discovery and first connections for 14 days after verification? Spellful uses a temporary account flag and sends only counts to its dashboard.
            You can change your choice in the <a href="/privacy" className="underline">privacy notice</a>.
          </p>
          {error && <p role="status" className="mt-2 text-sm">Couldn’t save your choice. Analytics remain off.</p>}
        </div>
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={() => save(false)}>Decline</Button>
          <Button variant="secondary" onClick={() => save(true)}>Allow analytics</Button>
        </div>
      </div>
    </section>
  );
}
