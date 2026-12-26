import type { Request as ExpressRequest } from 'express';
import { StrictMode, Suspense } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import type { HelmetServerState } from '@dr.pogodin/react-helmet';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Outlet,
  StaticRouterProvider,
  createStaticHandler,
  createStaticRouter,
  type RouteObject,
} from 'react-router';

import PageError from './components/PageError';
import RootLayout from './layouts/RootLayout';
import { completeSocialHead } from './lib/seo-document';
import Spinner from './components/Spinner';
import { JsonLdSiteUrlProvider } from './lib/json-ld-site-url-context';
import { routes } from './routes';

export interface RenderResult {
  html: string;
  head: string;
  status: number;
  redirect?: string;
}

const SpinnerFallback = () => (
  <div className="flex justify-center py-8 h-screen items-center">
    <Spinner />
  </div>
);

// Mirrors the layout wrapping in App.tsx so client and server render the same
// tree. Kept separate from the client `router` in App.tsx because
// createBrowserRouter touches `window` at module load and must never be
// evaluated in the SSR bundle.
const routeTree: RouteObject[] = [
  {
    element: (
      <Suspense fallback={<SpinnerFallback />}>
        <RootLayout>
          <Outlet />
        </RootLayout>
      </Suspense>
    ),
    children: [{ errorElement: <PageError />, children: routes }],
  },
];

const handler = createStaticHandler(routeTree);

export async function render(url: string, siteOrigin?: string, _socialPreviewImage?: string, req?: ExpressRequest): Promise<RenderResult> {
  // createStaticHandler works off a WHATWG Request. We only need the pathname +
  // search; scheme/host don't affect routing. Using a stable sentinel host
  // avoids env-dependent URL parsing.
  const context = await handler.query(new Request(new URL(url, siteOrigin || 'http://ssr')), {
    requestContext: {publicSpell: async (slug: string) => {
      const { getPublicSpell } = await import('./server/lib/public-spell-seo');
      return getPublicSpell(slug);
    }, publicHerb: async (slug: string) => {
      const { getPublicHerb } = await import('./server/lib/public-herb-seo');
      return getPublicHerb(slug);
    }, publicHerbNames: async () => {
      const { publicHerbs } = await import('./server/lib/public-herb-seo');
      return (await publicHerbs()).map(herb => herb.name);
    }, publicPostThread: async (id: number) => {
      const { publicPostThread } = await import('./server/lib/public-post-thread');
      return publicPostThread(id, req);
    }, publicProfilePreview: async (username: string) => {
      const { publicProfilePreview } = await import('./server/lib/public-profile-preview');
      return publicProfilePreview(username, req);
    }},
  });

  // A loader/action that throws a Response (or calls redirect()) surfaces here
  // as a Response instead of a StaticHandlerContext. Forward the redirect.
  if (context instanceof Response) {
    return {
      html: '',
      head: '',
      status: context.status,
      redirect: context.headers.get('Location') ?? undefined,
    };
  }

  const router = createStaticRouter(routeTree, context);
  const helmetContext: Record<string, unknown> & { helmet?: HelmetServerState } = {};
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5,
        gcTime: 1000 * 60 * 10,
        retry: 1,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: 0 },
    },
  });

  const stream = await renderToReadableStream(
    <StrictMode>
      <HelmetProvider context={helmetContext}>
        <QueryClientProvider client={queryClient}>
          <JsonLdSiteUrlProvider siteUrl={siteOrigin ?? ''}>
            <StaticRouterProvider router={router} context={context} />
          </JsonLdSiteUrlProvider>
        </QueryClientProvider>
      </HelmetProvider>
    </StrictMode>,
    { signal: AbortSignal.timeout(8000) },
  );
  // The template needs the complete route and its metadata in one HTML response.
  await stream.allReady;
  const html = await new Response(stream).text();

  const h = helmetContext.helmet;
  const head = h
    ? [
        h.title?.toString() ?? '',
        h.meta?.toString() ?? '',
        h.link?.toString() ?? '',
        h.script?.toString() ?? '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const notFound = context.matches.some(match => match.route.id === 'airo-not-found');
  return { html, head: completeSocialHead(head), status: notFound ? 404 : context.statusCode };
}
