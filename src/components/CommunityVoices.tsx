import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

interface Voice { id: number; postId: number; title: string; username: string; text: string }

/** Two or three real public replies. When there are none, it says so honestly instead of showing zeros. */
export function CommunityVoices({ heading = 'From the Lounge' }: { heading?: string }) {
  const { data } = useQuery({
    queryKey: ['community-voices'], staleTime: 60_000, retry: 1,
    queryFn: async ({ signal }): Promise<Voice[]> => {
      const response = await fetch('/api/community/voices', { signal });
      if (!response.ok) throw Error('Voices unavailable');
      return (await response.json()).voices;
    },
  });
  if (!data) return null;
  return <section aria-label={heading} className="rounded-2xl border border-border bg-card p-4 text-left">
    <h2 className="font-heading text-xl text-foreground">{heading}</h2>
    {data.length ? <ul className="mt-2 divide-y divide-border">{data.map(voice => <li key={voice.id}>
      <Link className="block py-3" to={'/community/post/' + voice.postId + '#reply-' + voice.id}>
        <span className="block text-sm leading-relaxed text-foreground">“{voice.text}”</span>
        <span className="mt-1 block text-xs text-muted-foreground">@{voice.username}{voice.title && <> on “{voice.title}”</>}</span>
      </Link></li>)}</ul>
      : <p className="mt-1 text-sm text-muted-foreground">We’re new. Be one of the first voices here.</p>}
    <Link className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4" to="/community/witches-lounge">Visit the Witch’s Lounge</Link>
  </section>;
}
