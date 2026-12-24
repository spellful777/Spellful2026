import { Link } from 'react-router';
import { useSession } from '@/lib/auth/auth-client';

/** Invites a visitor who just used a free tool. Members never see it. */
export function GuestJoinPrompt({ heading, body, returnTo = '/community' }: { heading: string; body: string; returnTo?: string }) {
  const { session, isPending } = useSession();
  if (isPending || session) return null;
  return <section aria-label="Join Spellful" className="mx-auto max-w-xl rounded-2xl border border-primary/30 bg-card p-6 text-center">
    <h2 className="font-heading text-2xl font-semibold text-foreground">{heading}</h2>
    <p className="mb-4 mt-1 text-sm text-muted-foreground">{body}</p>
    <Link to={'/signup?redirect=' + encodeURIComponent(returnTo)}
      className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 font-semibold text-primary-foreground">Join free</Link>
    <p className="mt-2 text-sm text-muted-foreground">Or <Link to="/community" className="inline-flex min-h-11 items-center font-semibold text-primary underline">look around first</Link></p>
  </section>;
}
