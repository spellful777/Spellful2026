import { ResourceFeedShare } from '@/components/ResourceFeedShare';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '@/lib/auth/auth-client';

const endpoint = '/api/grimoire/resource-spreads';

export function ResourceSpreadActions({ spread }: { spread: string }) {
  const { user, isPending } = useSession();
  const navigate = useNavigate();
  const client = useQueryClient();
  const key = ['resource-spreads', user?.id];
  const login =
    '/login?redirect=' + encodeURIComponent('/resources#spread-' + spread);
  const { data } = useQuery<Record<string, number>>({
    queryKey: key,
    enabled: !!user,
    queryFn: async ({ signal }) => {
      const response = await fetch(endpoint, { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('Could not load saved spreads');
      return response.json();
    },
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const entry = data?.[spread];
  async function save() {
    if (!user) return navigate(login);
    setBusy(true);
    setError('');
    try {
      await client.cancelQueries({ queryKey: key });
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spread }),
      });
      if (response.status === 401) {
        navigate(login);
        return;
      }
      if (!response.ok) throw new Error();
      const { id } = await response.json();
      client.setQueryData<Record<string, number>>(key, (previous) => ({
        ...previous,
        [spread]: id,
      }));
      void client.invalidateQueries({ queryKey: key });
    } catch {
      setError('Your spread could not be saved. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="resource-actions">
        <ResourceFeedShare path={'/resources#spread-' + spread} title={'Tarot spread: ' + spread.replaceAll('-', ' ')} />
        {(spread === 'one-card' || spread === 'three-card') && (
          <Link
            className="resource-action primary"
            to={'/tarot?spread=' + spread + '#reading'}
          >
            Try this spread
          </Link>
        )}
        {entry ? (
          <Link
            className="resource-action"
            to={'/grimoire?view=saved&type=tarot&entry=' + entry}
          >
            {spread === 'shadow-work'
              ? 'Open private reflection'
              : 'Open in Grimoire'}
          </Link>
        ) : (
          <button
            className="resource-action"
            disabled={busy || isPending}
            onClick={save}
          >
            {busy ? 'Saving…' : 'Save to Grimoire'}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
