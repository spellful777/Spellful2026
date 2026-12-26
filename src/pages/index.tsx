import MemberHome from '@/components/MemberHome';
import { HOME_FEED, isWelcomeHome } from '@/lib/community-navigation';
import PublicHome from '@/components/WelcomePage';
export { default as PublicHome } from '@/components/WelcomePage';
import CommunityPage from './community/index';
import { Navigate, useLocation, useSearchParams } from 'react-router';
import { SessionCheckRetry, useSession } from '@/lib/auth/auth-client.tsx';

export default function HomePage() {
  const [params] = useSearchParams();
  const { session, isPending, sessionCheckFailed } = useSession();
  const feed = params.get('feed');
  const { pathname, search } = useLocation();
  // Render the public welcome on the server and before the auth lookup completes.
  // Explicit feed/composer URLs keep their existing session guards and destinations.
  if (!session && isWelcomeHome(pathname, search)) return <PublicHome trackView={!isPending} />;
  if (session && isWelcomeHome(pathname, search)) return <MemberHome key={session.user.id} member={session.user} />;
  if (feed !== 'following' && feed !== 'explore') return <CommunityPage />;
  if (isPending) return <p role="status" className="p-5">Loading Coven…</p>;
  if (!session) {
    if (feed === 'explore') return <Navigate replace to="/community" />;
    if (sessionCheckFailed) return <SessionCheckRetry />;
    return <Navigate replace to={`/login?redirect=${encodeURIComponent(HOME_FEED)}`} />;
  }
  return <Navigate replace to={feed === 'following' ? '/community?filter=following' : '/community'} />;
}
