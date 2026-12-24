/**
 * @vitest-environment jsdom
 */
import { act, render } from '@testing-library/react';
import React from 'react';
import { type RouteObject } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

// Swap createBrowserRouter for createMemoryRouter so we can navigate in tests.
// The capture happens when App.tsx is imported (module-level router init).
let testRouter: { navigate: (path: string) => Promise<void> };
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return {
    ...actual,
    createBrowserRouter: (routes: RouteObject[]) => {
      const r = actual.createMemoryRouter(routes);
      testRouter = r;
      return r;
    },
  };
});

// Stub layout/UI dependencies so the test is fast and focused.
vi.mock('../layouts/RootLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));
vi.mock('../components/Spinner', () => ({ default: () => null }));
vi.mock('@/components/CookieBannerErrorBoundary', () => ({
  default: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));
vi.mock('../routes', () => ({
  routes: [{ path: '*', element: React.createElement('span') }] as RouteObject[],
}));
vi.mock('../../export-plugins/AiroErrorBoundary', () => ({
  default: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));
vi.mock('@/components/CookieBanner', () => ({ default: () => null }));

// Page counts need a stored choice, and cover only the listed public pages.
async function visit(path: string) {
  window.history.replaceState({}, '', path);
  await act(async () => { await testRouter.navigate(path); });
}

type DataLayerEntry = { schema: string; version: string; data: { virtualPath: string } };

beforeEach(() => {
  vi.resetModules();
  window._signalsDataLayer = [];
  window._allowCT = true;
  window.history.replaceState({}, '', '/');
  localStorage.setItem('spellful-web-analytics-v3', JSON.stringify({ analytics: true, timestamp: Date.now() }));
});

it('pushes add_virtual_page_view with the new pathname when the route changes', async () => {
  const { default: App } = await import('../App');
  render(<App />);

  await visit('/explore');

  const views = (window._signalsDataLayer as DataLayerEntry[]).filter(
    (e) => e.schema === 'add_virtual_page_view' && e.data.virtualPath !== '/',
  );
  // Length assertion also covers the non-idle guard: without it, the subscriber
  // fires twice per navigation (once while loading, once when idle).
  expect(views).toHaveLength(1);
  expect(views[0]).toEqual({
    schema: 'add_virtual_page_view',
    version: 'v1',
    data: { virtualPath: '/explore' },
  });
});

it('does not push when analytics consent is not given', async () => {
  window._allowCT = false;
  const { default: App } = await import('../App');
  render(<App />);

  await visit('/explore');

  const views = (window._signalsDataLayer as DataLayerEntry[]).filter(
    (e) => e.schema === 'add_virtual_page_view' && e.data.virtualPath !== '/',
  );
  expect(views).toHaveLength(0);
});

it('stops pushing after consent is revoked', async () => {
  const { default: App } = await import('../App');
  render(<App />);

  await visit('/explore');

  window._allowCT = false;

  await visit('/about');

  const views = (window._signalsDataLayer as DataLayerEntry[]).filter(
    (e) => e.schema === 'add_virtual_page_view' && e.data.virtualPath !== '/',
  );
  expect(views).toHaveLength(1);
  expect(views[0]).toMatchObject({ data: { virtualPath: '/explore' } });
});

it('does not push a duplicate when navigating to the same pathname twice', async () => {
  const { default: App } = await import('../App');
  render(<App />);

  await visit('/about');
  await visit('/about');

  const views = (window._signalsDataLayer as DataLayerEntry[]).filter(
    (e) => e.schema === 'add_virtual_page_view' && e.data.virtualPath === '/about',
  );
  expect(views).toHaveLength(1);
});

it('never reports private pages or addresses carrying search text', async () => {
  const { default: App } = await import('../App');
  render(<App />);
  await visit('/messages');
  await visit('/explore?q=private+words');
  const views = (window._signalsDataLayer as DataLayerEntry[]).filter(
    (e) => e.schema === 'add_virtual_page_view' && e.data.virtualPath !== '/',
  );
  expect(views).toHaveLength(0);
});
