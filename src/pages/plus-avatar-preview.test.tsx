import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/storekit', () => ({
  fetchPlusProduct: vi.fn(), purchasePlus: vi.fn(), restorePurchases: vi.fn(), retryUnfinishedPurchases: vi.fn(),
}));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: null }) }));
vi.mock('@/lib/use-plus-entitlement', () => ({ useEntitlement: vi.fn() }));

import { ProfileStudioPreview } from './plus';

describe('Plus profile photo entry', () => {
  it('opens the real photo editor for a Plus member, including after previewing another option', () => {
    render(<MemoryRouter><ProfileStudioPreview isSubscribed isSignedIn /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Upload your photo' })).toHaveAttribute('href', '/account/profile#profile-picture');
    fireEvent.click(screen.getByRole('button', { name: 'Banner' }));
    expect(screen.queryByRole('link', { name: 'Upload your photo' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'See custom profile photo uploads' }));
    expect(screen.getByRole('link', { name: 'Upload your photo' })).toHaveAttribute('href', '/account/profile#profile-picture');
  });

  it('offers Plus or sign-in to a visitor without presenting a working upload', () => {
    render(<MemoryRouter><ProfileStudioPreview isSubscribed={false} isSignedIn={false} /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: 'Upload your photo' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Unlock photo uploads' })).toHaveAttribute('href', '#plus-membership');
    expect(screen.getByRole('link', { name: 'Already a Plus member? Sign in' })).toHaveAttribute('href', '/login?redirect=%2Faccount%2Fprofile%23profile-picture');
  });

  it('does not sell a second subscription when a member check is unavailable', () => {
    render(<MemoryRouter><ProfileStudioPreview isSubscribed={false} isSignedIn canExplorePlus={false} /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: 'Unlock photo uploads' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Profile Studio' })).toHaveAttribute('href', '/account/profile#profile-picture');
  });
});
