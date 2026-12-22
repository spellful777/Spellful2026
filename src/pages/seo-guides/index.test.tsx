// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { HelmetProvider, type HelmetServerState } from '@dr.pogodin/react-helmet';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import GuidesPage from './index';
import { guideGroups, guidePath } from '@/lib/public-guides';

it('renders every public guide and its structured collection without sign-in or browser JavaScript', () => {
  const context: {helmet?: HelmetServerState} = {};
  const html = renderToString(<HelmetProvider context={context}><MemoryRouter><GuidesPage /></MemoryRouter></HelmetProvider>);
  for (const group of guideGroups) for (const guide of group.guides) expect(html).toContain('href="' + guidePath(guide.slug) + '"');
  expect(html).toContain('Free guides to your spiritual practice');
  expect(context.helmet?.title.toString()).toContain('Free Witchcraft, Tarot &amp; Astrology Guides');
  expect(context.helmet?.script.toString()).toContain('CollectionPage');
});
