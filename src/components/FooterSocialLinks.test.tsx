import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Footer from '@/layouts/parts/Footer';
import { SeoGuideShell } from './SeoGuideTemplate';

vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ isAuthenticated: false }) }));
vi.mock('@/components/CovenConversation', () => ({ CovenConversation: () => null }));

describe('Spellful social links', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it.each([
    ['site', <Footer />],
    ['guide', <SeoGuideShell slug="moon-sign-meaning" canonicalUrl="https://spellful.com/seo-guides/moon-sign-meaning/">Guide</SeoGuideShell>],
  ] as const)('links to the official profiles in the %s footer', (_, page) => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
    render(<HelmetProvider><MemoryRouter>{page}</MemoryRouter></HelmetProvider>);
    const footer = within(screen.getByRole('contentinfo'));
    const social = within(footer.getByRole('navigation', { name: 'Follow Spellful' }));
    for (const [name, href] of Object.entries({
      Facebook: 'https://www.facebook.com/joinspellful',
      Instagram: 'https://www.instagram.com/joinspellful/',
      TikTok: 'https://www.tiktok.com/@spellful.witchtok',
    })) {
      const link = social.getByRole('link', { name: `Follow Spellful on ${name} (opens in a new tab)` });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });
});
