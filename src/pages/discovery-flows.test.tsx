import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import CommunitySearchPage from './community/search';
import { ForumDirectory } from '@/components/ForumDirectory';
import { GUESTBOOK_LIMIT, validGuestbookText, maySignGuestbook } from '@/lib/guestbook';
import { suggestPublicTopic } from '@/lib/spark-topics';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('prefers a known public topic and keeps the tag when refining forum search', async () => {
  const fetcher = vi.fn(async (url:string) => Response.json({
    posts: new URL(url, 'https://example.invalid').searchParams.get('q') === 'Tarot'
      ? [{id:44, title:'Cards', authorName:'Sage', authorUsername:'sage'}] : [],
    hasMore:false,
  }));
  vi.stubGlobal('fetch',fetcher);
  render(<MemoryRouter initialEntries={['/community/search?scope=forums&tag=tarot&q=tarrot&page=2']}><CommunitySearchPage/></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button',{name:'Try Tarot'}));
  expect(await screen.findByRole('link',{name:'Sage'})).toHaveAttribute('href','/u/sage');
  expect(fetcher.mock.calls.at(-1)?.[0]).toContain('q=Tarot&tag=tarot&page=1&scope=forums');
  fireEvent.change(screen.getByLabelText('Search posts'), {target: {value:'cards'}});
  fireEvent.click(screen.getByRole('button',{name:'Search'}));
  await screen.findByText('No matching posts.');
  expect(fetcher.mock.calls.at(-1)?.[0]).toContain('q=cards&tag=tarot&page=1&scope=forums');
  fireEvent.click(screen.getByRole('button',{name:'Remove filter'}));
  await screen.findByText('No matching posts.');
  expect(fetcher.mock.calls.at(-1)?.[0]).toContain('q=cards&tag=&page=1&scope=forums');
  expect(suggestPublicTopic('@tarrot')).toBeUndefined();
  expect(suggestPublicTopic('tarotart')).toBeUndefined();
});

it('shows all-joined separately from no matching forums and still searches joined items', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([
    {id:1,name:'Cards',description:'Tarot',slug:'cards',joined:true},
    {id:2,name:'Herbs',description:'Plants',slug:'plants',joined:true},
  ])));
  render(<MemoryRouter><ForumDirectory viewer="A"/></MemoryRouter>);
  expect(await screen.findByText('You’ve joined every available forum.')).toBeVisible();
  const input = screen.getByRole('searchbox');
  fireEvent.change(input,{target:{value:'Tarot'}});
  expect(screen.queryByText('Herbs')).toBeNull();
  expect(screen.getByText('Cards')).toBeVisible();
  fireEvent.change(input,{target:{value:'empty'}});
  expect(screen.getByText('No matching forums.')).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Clear search'}));
  expect(screen.getByText('Herbs')).toBeVisible();
});

it('aligns note length, actor eligibility and legacy guestbook values', () => {
  expect(GUESTBOOK_LIMIT).toBe(300);
  expect(validGuestbookText('x'.repeat(300))).toBe(true);
  expect(validGuestbookText('x'.repeat(301))).toBe(false);
  expect(validGuestbookText('   ')).toBe(false);
  expect(maySignGuestbook('everyone',false)).toBe(true);
  expect(maySignGuestbook('members',false)).toBe(true);
  expect(maySignGuestbook('coven',false)).toBe(false);
  expect(maySignGuestbook('coven',true)).toBe(true);
  expect(maySignGuestbook('nobody',true)).toBe(false);
});
