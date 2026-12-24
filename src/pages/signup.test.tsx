import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { MemoryRouter, useLocation } from 'react-router';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import SignupPage from './signup';
import { holdIntent } from '@/lib/guest-intent';
import { pendingSignup, savePendingSignup } from '@/lib/pending-signup';

const auth = vi.hoisted(() => ({ send: vi.fn(), signIn: vi.fn(), get: vi.fn(), refetch: vi.fn() }));
vi.mock('@/lib/auth/auth-client', () => ({
  useSession: () => ({ session: null, isPending: false, refetch: auth.refetch }),
  authClient: { emailOtp: { sendVerificationOtp: auth.send }, signIn: { emailOtp: auth.signIn }, getSession: auth.get },
}));
vi.mock('@/components/CommunityVoices', () => ({ CommunityVoices: () => null }));

function Where() { const { pathname, search, hash } = useLocation(); return <output>{pathname + search + hash}</output>; }
const open = (path: string) => render(<HelmetProvider><MemoryRouter initialEntries={[path]}><SignupPage /><Where /></MemoryRouter></HelmetProvider>);
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  document.elementFromPoint = () => null;
  auth.send.mockResolvedValue({ error: null });
  auth.signIn.mockResolvedValue({ error: null });
  auth.get.mockResolvedValue({ data: { user: { username: null } } });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({})));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
// The code field leaves 50 ms timers behind. Let them finish while the page still exists.
afterAll(() => new Promise(resolve => setTimeout(resolve, 75)));

it('goes from email to code to name, then back to the held reading', async () => {
  holdIntent({ kind: 'tarot', title: 'Four of Wands', spread: 'daily', intention: '', cards: [{ id: 25, reversed: false }] });
  open('/signup?from=tarot&redirect=%2Ftarot%3Fresume%3D1%23reading');
  expect(await screen.findByRole('heading', { name: 'Where should we keep your Four of Wands?' })).toBeVisible();
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'reader@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }));
  expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeVisible();
  expect(auth.send).toHaveBeenCalledWith({ email: 'reader@example.com', type: 'sign-in' });
  fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } });
  const name = await screen.findByLabelText('Username');
  expect((name as HTMLInputElement).value).toMatch(/^[A-Za-z0-9]{3,12}$/);
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('/tarot?resume=1#reading')).toBeInTheDocument();
  expect(pendingSignup()).toBeNull();
});

it('keeps the code step after someone leaves to read their email', async () => {
  savePendingSignup({ email: 'reader@example.com', redirect: '/birth-chart?resume=1', from: 'chart' });
  auth.get.mockResolvedValue({ data: { user: { username: 'rowan' } } });
  open('/signup');
  expect(await screen.findByText('reader@example.com')).toBeVisible();
  fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } });
  expect(await screen.findByText('/birth-chart?resume=1')).toBeInTheDocument();
});

it('sends two-factor accounts to their password', async () => {
  savePendingSignup({ email: 'reader@example.com', redirect: '/', from: null });
  auth.signIn.mockResolvedValue({ error: { code: 'PASSWORD_REQUIRED', status: 403 } });
  open('/signup');
  await screen.findByText('reader@example.com');
  fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } });
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('two-factor sign-in'));
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?redirect=%2F');
});

it('never leaves the site after joining', async () => {
  savePendingSignup({ email: 'reader@example.com', redirect: 'https://evil.example/', from: null });
  auth.get.mockResolvedValue({ data: { user: { username: 'rowan' } } });
  open('/signup?redirect=%2F%2Fevil.example');
  await screen.findByText('reader@example.com');
  fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } });
  expect(await screen.findByText('/')).toBeInTheDocument();
});
