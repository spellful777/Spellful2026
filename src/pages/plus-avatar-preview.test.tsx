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
  it('opens the real photo editor for any signed-in member, including after previewing another option', () => {
    render(<MemoryRouter><ProfileStudioPreview isSignedIn /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Upload your photo' })).toHaveAttribute('href', '/account/profile#profile-picture');
    expect(screen.getByText('Free')).toBeInTheDocument();
    expect(screen.queryByText('Plus')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Banner' }));
    fireEvent.click(screen.getByTitle('Midnight'));
    expect(screen.getByText('Plus')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Upload your photo' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'See custom profile photo uploads' }));
    expect(screen.getByRole('link', { name: 'Upload your photo' })).toHaveAttribute('href', '/account/profile#profile-picture');
  });

  it('sends visitors through sign-in and back to the free photo picker', () => {
    render(<MemoryRouter><ProfileStudioPreview isSignedIn={false} /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: 'Unlock photo uploads' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in to upload your photo' })).toHaveAttribute('href', '/login?redirect=%2Faccount%2Fprofile%23profile-picture');
  });
});
