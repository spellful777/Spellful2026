import { useEffect, useState } from 'react';
import { COMMENT_GIF_SETTING } from '@/lib/spark-comments';

function localPreference() {
  try { return localStorage.getItem(COMMENT_GIF_SETTING) !== 'false'; }
  catch { return true; }
}

/** Keep post and reply GIF controls aligned with the member's privacy preference. */
export function useCommentGifsEnabled(memberId: string | undefined) {
  return useComposerPrivacy(memberId).gifsEnabled;
}

export function useComposerPrivacy(memberId: string | undefined) {
  const [allowed, setAllowed] = useState(localPreference);
  const [visibility, setVisibility] = useState<string>();
  useEffect(() => {
    if (!memberId) return;
    const abort = new AbortController();
    setVisibility(undefined);
    setAllowed(localPreference());
    fetch('/api/account/privacy-settings', { signal: abort.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (abort.signal.aborted) return;
        setVisibility(data?.settings?.profileVisibility);
        setAllowed(typeof data?.settings?.commentGifsEnabled === 'boolean'
          ? data.settings.commentGifsEnabled : localPreference());
      }).catch(() => { if (!abort.signal.aborted) setAllowed(localPreference()); });
    return () => abort.abort();
  }, [memberId]);
  return { gifsEnabled: !!memberId && allowed, visibility };
}
