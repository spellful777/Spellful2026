// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { HelmetProvider, type HelmetServerState } from '@dr.pogodin/react-helmet';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import WelcomePage, { welcomeDescription, welcomeTitle } from './WelcomePage';
import { ACADEMY_TOPICS } from '@/lib/academy-data';
import { isWelcomeHome } from '@/lib/community-navigation';

describe('public welcome page', () => {
  it('server renders the welcome, discoverable tool links and search metadata without a session', () => {
    const context: { helmet?: HelmetServerState } = {};
    const html = renderToString(<HelmetProvider context={context}><QueryClientProvider client={new QueryClient()}><MemoryRouter>
      <WelcomePage trackView={false} />
    </MemoryRouter></QueryClientProvider></HelmetProvider>);
    expect(html).toContain('Find your magic.');
    expect(html).toContain('Magic is better together.');
    expect(html).toContain('href="/community"');
    expect(html).toContain('href="/tarot"');
    expect(html).toContain('href="/birth-chart"');
    expect(html).toContain('href="/moon-calendar"');
    expect(html).toContain('href="/learn"');
    expect(html).toContain('/assets/media/welcome-altar.webp');
    expect(html).toContain(ACADEMY_TOPICS.reduce((count, topic) => count + topic.lessons.length, 0) + ' free Academy lessons');
    expect(html).toContain('Source-labeled herb library');
    expect(html).toContain('Founding Creator Program');
    expect(html).toContain('Cosmetic profile customization only');
    expect(html.match(/class="welcome-tool-card"/g)).toHaveLength(4);
    expect(context.helmet?.title.toString()).toContain(welcomeTitle.replace('&', '&amp;'));
    expect(context.helmet?.meta.toString()).toContain(welcomeDescription);
  });
  it.each(['', '?utm_source=search', '?utm_campaign=social'])('keeps the front door public with %s', search => {
    expect(isWelcomeHome('/', search)).toBe(true);
  });
  it.each(['?compose=1', '?feed=following', '?feed=explore', '?view=forums', '?filter=public'])('retains existing explicit feed and compose routes for %s', search => {
    expect(isWelcomeHome('/', search)).toBe(false);
  });
});
