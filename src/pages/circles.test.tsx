import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { MemoryRouter, Route, Routes } from 'react-router';
import CirclesPage from './circles';
import { weeklyPractice } from '@/lib/weekly-practice';

const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: session }));
vi.mock('@/components/CovenConversation', () => ({ CovenConversation: ({source}: {source:string}) => <p>{source}</p> }));

function open(view: string, viewer?: string) {
  session.mockReturnValue({ session: viewer ? { user: { id: viewer } } : null });
  render(<QueryClientProvider client={new QueryClient()}><HelmetProvider>
    <MemoryRouter initialEntries={['/circles' + view]}><Routes>
      <Route path="/circles" element={<CirclesPage />} />
      <Route path="/community/post/42" element={<h1>New discussion</h1>} />
    </Routes></MemoryRouter>
  </HelmetProvider></QueryClientProvider>);
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

it('allows visitors to read circles and retains the return path on sign-in', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ circles: [
    { id: 2, name: 'Lunar practice', post_id: 17, member_count: 1, description: 'Watch the sky.' },
  ] })));
  open('');
  expect(await screen.findByRole('link', {name: 'Open discussion'})).toHaveAttribute('href', '/community/post/17');
  expect(screen.getByText('Sign in to join')).toHaveAttribute('href', '/login?redirect=%2Fcircles');
});

it('joins by explicit membership state and offers a retry after failure', async () => {
  let joined = false;
  let writes = 0;
  const request = vi.fn(async (_: string, options: RequestInit) => {
    if (options.method === 'POST') {
      if (++writes === 1) return Response.json({}, {status:503});
      joined = JSON.parse(String(options.body)).joined;
      return Response.json({joined});
    }
    return Response.json({circles:[{id:3,name:'Summer',description:'Sunrise',my_status:joined?'active':null}]});
  });
  vi.stubGlobal('fetch',request);
  open('', 'sage');
  fireEvent.click(await screen.findByRole('button',{name:'Join Summer'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save');
  fireEvent.click(screen.getByRole('button',{name:'Join Summer'}));
  expect(await screen.findByRole('button',{name:'Leave Summer'})).toBeVisible();
  expect(writes).toBe(2);
});

it('publishes only on confirmation and retains a private group alternative', async () => {
  const fetcher = vi.fn(async (_:string, _options:RequestInit) => Response.json({postId:42}));
  vi.stubGlobal('fetch',fetcher);
  open('?view=create','sage');
  expect(screen.getByRole('link',{name:/Start a private group/})).toHaveAttribute('href','/messages?circle=new');
  fireEvent.change(screen.getByLabelText('Circle name'),{target:{value:'Moon walks'}});
  fireEvent.change(screen.getByLabelText('Invitation'),{target:{value:'Join us tonight'}});
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Publish public circle'));
  await waitFor(() => expect(screen.getByText('New discussion')).toBeVisible());
  expect(JSON.parse(String(fetcher.mock.calls[0][1].body))).toMatchObject({
    name:'Moon walks', description:'Join us tonight', startsAt:null, draftToken:expect.any(String),
  });
});

it('keeps weekly checks local and separate for each user', () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch',fetcher);
  open('?view=practice','sage');
  fireEvent.click(screen.getAllByRole('button',{pressed:false})[0]);
  expect(screen.getByText('1 of 7')).toBeVisible();
  cleanup();
  open('?view=practice','fern');
  expect(screen.getByText('0 of 7')).toBeVisible();
  cleanup();
  open('?view=practice','sage');
  expect(screen.getByText('1 of 7')).toBeVisible();
  expect(fetcher).not.toHaveBeenCalled();
});

it('rolls the shared prompt over on Monday UTC, including over New Year', () => {
  const week = (date:string) => weeklyPractice(new Date(date)).source;
  expect(week('2027-01-03T23:59:59Z')).toBe(week('2026-12-28T00:00:00Z'));
  expect(week('2027-01-04T00:00:00Z')).toBe('weekly-ritual:2027-01-04');
});
