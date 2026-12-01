import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { ArrowLeft, Bell } from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { uploadedMediaUrl } from '@/lib/native-api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface ActivityUpdate {
  id: number;
  type: string;
  message: string | null;
  createdAt: string;
  isRead: boolean;
  actorName: string | null;
  actorImage: string | null;
  actorUsername: string | null;
}

type Result = {
  scope: string;
  status: 'ready' | 'unavailable' | 'failed' | 'signed-out';
  notification?: ActivityUpdate;
};

/** Read-only destination for updates whose content lives in Activity itself. */
export default function ActivityUpdatePage() {
  const { id = '' } = useParams<{ id: string }>();
  const { session, isPending, sessionCheckFailed, refetch } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const viewer = session?.user.id;
  const scope = `${viewer ?? ''}:${id}`;
  const current = result?.scope === scope ? result : null;
  const notification = current?.status === 'ready' ? current.notification : undefined;
  const title = notification?.type === 'owl' || notification?.actorUsername === 'hexley' ? 'Hexley update' : 'Activity update';
  const destination = location.pathname + location.search + location.hash;
  const loginPath = '/login?redirect=' + encodeURIComponent(destination);

  useEffect(() => {
    if (isPending || sessionCheckFailed || !viewer) return;
    if (!/^[1-9]\d*$/.test(id)) {
      setResult({ scope, status: 'unavailable' });
      return;
    }
    const request = new AbortController();
    setResult(null);
    void fetch(`/api/community/notifications/${id}`, {
      signal: request.signal, cache: 'no-store', credentials: 'include',
    }).then(async response => {
      if (request.signal.aborted) return;
      if (response.status === 401) {
        setResult({ scope, status: 'signed-out' });
        return;
      }
      if ([400, 403, 404].includes(response.status)) {
        setResult({ scope, status: 'unavailable' });
        return;
      }
      if (!response.ok) throw new Error('Could not load update');
      const { notification: update } = await response.json() as { notification: ActivityUpdate };
      if (!update || update.id !== Number(id) || update.type === 'unavailable') {
        if (!request.signal.aborted) setResult({ scope, status: 'unavailable' });
        return;
      }
      if (!request.signal.aborted) setResult({ scope, status: 'ready', notification: update });
    }).catch(() => {
      if (!request.signal.aborted) setResult({ scope, status: 'failed' });
    });
    return () => request.abort();
  }, [id, viewer, scope, isPending, sessionCheckFailed, attempt]);

  useEffect(() => {
    if (!notification) return;
    heading.current?.focus({ preventScroll: true });
  }, [notification]);

  const backToActivity = () => {
    if (location.state?.fromActivity === true && window.history.state?.idx > 0) navigate(-1);
    else navigate('/community/notifications', { replace: true });
  };

  if (!isPending && !sessionCheckFailed && (!session || current?.status === 'signed-out')) {
    return <Navigate to={loginPath} replace />;
  }

  const date = notification ? new Date(notification.createdAt) : null;
  const validDate = date && Number.isFinite(date.getTime());
  const loading = isPending || (!sessionCheckFailed && !current);

  return <>
    <Helmet>
      <title>{title} · Spellful</title>
      <meta name="robots" content="noindex, nofollow" />
      <meta name="description" content="Your private Spellful activity update." />
    </Helmet>
    <main className="mx-auto min-h-[60vh] max-w-3xl px-4 py-6 md:py-8">
      <button type="button" onClick={backToActivity}
        className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-primary focus-visible:outline-primary">
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to Activity
      </button>
      <div className="mb-6 flex items-center gap-3">
        <Bell aria-hidden="true" className="size-6 text-primary" />
        <h1 ref={heading} tabIndex={-1} className="font-heading text-3xl text-foreground focus:outline-none">{title}</h1>
      </div>

      {loading ? <div role="status" aria-label="Loading activity update" className="rounded-xl border border-border bg-card p-5 space-y-4">
        <Skeleton className="h-9 w-40" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-3/4" />
      </div> : sessionCheckFailed ? <div className="rounded-xl border border-border bg-card p-5">
        <p role="status" className="text-sm text-muted-foreground">We couldn’t check your session. Please try again.</p>
        <Button variant="outline" className="mt-4" onClick={() => void refetch()}>Retry</Button>
      </div> : current?.status === 'failed' ? <div className="rounded-xl border border-border bg-card p-5">
        <p role="status" className="text-sm text-muted-foreground">Couldn’t load this update. Please try again.</p>
        <Button variant="outline" className="mt-4" onClick={() => setAttempt(value => value + 1)}>Retry</Button>
      </div> : current?.status === 'unavailable' ? <div className="rounded-xl border border-border bg-card p-5">
        <p role="status" className="text-sm text-muted-foreground">This update is no longer available.</p>
        <Button variant="outline" className="mt-4" onClick={backToActivity}>Return to Activity</Button>
      </div> : notification ? <article className="rounded-xl border border-primary/25 bg-card p-5 md:p-6" aria-label={title}>
        {(notification.actorName || notification.actorUsername || validDate) && <header className="mb-4 flex items-center gap-3">
          {notification.actorImage && <img src={uploadedMediaUrl(notification.actorImage)} alt="" className="size-10 shrink-0 rounded-full object-cover" />}
          <div className="min-w-0">
            {(notification.actorName || notification.actorUsername) && <p className="break-words text-sm font-semibold text-foreground">
              {notification.actorName ?? `@${notification.actorUsername}`}
            </p>}
            {validDate && <time dateTime={date.toISOString()} className="text-xs text-muted-foreground">{date.toLocaleString()}</time>}
          </div>
        </header>}
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
          {notification.message || 'No additional details are available for this update.'}
        </p>
      </article> : null}
    </main>
  </>;
}
