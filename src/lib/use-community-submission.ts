import { useRef } from 'react';
import { secureUuid } from './secure-uuid';

export function useCommunitySubmission() {
  const prior = useRef<{ payload: string; token: string } | null>(null);

  function submitBody(payload: object) {
    const body = JSON.stringify(payload);
    if (prior.current?.payload !== body) {
      prior.current = { payload: body, token: secureUuid() };
    }
    return JSON.stringify({ ...payload, draftToken: prior.current.token });
  }

  return { submitBody, markSubmitted: () => { prior.current = null; } };
}
