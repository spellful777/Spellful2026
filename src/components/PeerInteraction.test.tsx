import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { captionCues, mediaDescriptions } from '@/lib/media-description';
import { groupReplies, useReplies, type CommunityReply } from '@/hooks/useCommunityPost';
import { ReportModal } from './ReportModal';
import SparkHeartButton from './SparkHeartButton';

const auth = vi.hoisted(() => ({member: true}));
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: auth.member ? {user:{id:'a'}} : null }) }));
vi.mock('@/lib/sensory', () => ({ feel: vi.fn(), useSensory: () => ({ animations:false }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); auth.member = true; });

it('requests direct children on demand, deduplicates deep links and clears on peer changes', async () => {
  const root = { id:10, parentId:null, hasChildren:true };
  const child = { id:11, parentId:10 };
  const request = vi.fn(async (url:string) => {
    const params = new URL(url, 'https://example.invalid').searchParams;
    if (params.get('parent') === '10') return Response.json({replies:[child, { id:12, parentId:10 }], next:null});
    if (params.get('after') === '10') return Response.json({replies:[root, {id:20, parentId:null}], next:null});
    return Response.json({replies:[root, child],next:{after:10,score:123}});
  });
  vi.stubGlobal('fetch',request);
  const {result} = renderHook(() => useReplies(5,'chrono','a',11));
  await waitFor(() => expect(result.current.replies).toHaveLength(2));
  expect(request.mock.calls[0][0]).toContain('paged=1&focus=11');
  expect(result.current.hasMore(result.current.replies[0])).toBe(true);
  act(() => {result.current.loadMore(10);result.current.loadMore(10);});
  await waitFor(() => expect(result.current.groups.get(10)?.map(r => r.id)).toEqual([11,12]));
  expect(request).toHaveBeenCalledTimes(2);
  expect(result.current.hasMore(result.current.replies[0])).toBe(false);
  act(() => result.current.loadMore());
  await waitFor(() => expect(result.current.groups.get(0)?.map(r => r.id)).toEqual([10,20]));
  expect(request.mock.calls[2][0]).toContain('after=10&score=123');
  expect(result.current.hasMore()).toBe(false);
  request.mockResolvedValueOnce(Response.json({ replies:[], next:null }));
  act(() => {window.dispatchEvent(new CustomEvent('spellful:peer-safety',{detail:{action:'hide',userId:'b'}}));});
  expect(result.current.replies).toEqual([]);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.replies).toEqual([]);
});

it('keeps an authorized deep link visible as earlier ancestor pages arrive', () => {
  const reply = {id: 600, parentId:500} as CommunityReply;
  const previous = {id:500,parentId:400} as CommunityReply;
  expect(groupReplies([reply]).get(0)).toEqual([reply]);
  const grouped = groupReplies([reply, previous]);
  expect(grouped.get(0)).toEqual([previous]);
  expect(grouped.get(500)).toEqual([reply]);
});

it('bounds descriptions, aligns photo fields and honors video cue timestamps', () => {
  expect(mediaDescriptions([' first ', 'second'],2)).toEqual(['first','second']);
  expect(mediaDescriptions(['incomplete'],2)).toBeNull();
  expect(mediaDescriptions(['x'.repeat(1001)],1)).toBeNull();
  expect(captionCues('[0] Opening\n[1.5] Closing',4)).toEqual([
    {start:0,end:1.5,text:'Opening'}, {start:1.5,end:4,text:'Closing'},
  ]);
  expect(captionCues('Opening\nClosing',4)[1]).toEqual({start:2,end:4,text:'Closing'});
  expect(captionCues('Opening',Infinity)).toEqual([]);
});

it('submits a single desired reaction and rolls back when there is no acknowledgement', async () => {
  let finish!: (response:Response)=>void;
  const request = vi.fn(() => new Promise<Response>(resolve => {finish=resolve;}));
  vi.stubGlobal('fetch',request);
  render(<SparkHeartButton postId={5} liked={false} likeCount={2} regularLike/>);
  const like = screen.getByRole('button',{name:'Like, 2 total'});
  fireEvent.click(like);
  fireEvent.click(like);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith('/api/community/posts/5/like',expect.objectContaining({body:'{"liked":true}'}));
  expect(like).toHaveAttribute('aria-disabled','true');
  await act(async () => finish(Response.json({})));
  expect(like).toHaveAttribute('aria-pressed','false');
  expect(like).toHaveAccessibleName('Like, 2 total');
  expect(screen.getByRole('status')).toHaveTextContent('Try again');
});

function Report() {
  const [open,setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)}>Report a reply</button>
    <ReportModal open={open} targetType="reply" targetId={11} onClose={() => setOpen(false)} /></>;
}

it('names report controls, preserves failed notes and returns keyboard focus after Escape', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ok:true}))
    .mockResolvedValueOnce(Response.json({ok:true,caseId:17})));
  render(<Report/>);
  const opener = screen.getByText('Report a reply');
  opener.focus();
  fireEvent.click(opener);
  expect(screen.getByRole('dialog',{name:'Report reply'})).toBeVisible();
  const reason = screen.getByLabelText('Harassment or bullying');
  await waitFor(() => expect(reason).toHaveFocus());
  fireEvent.click(reason);
  const notes = screen.getByLabelText(/Additional details/);
  fireEvent.change(notes,{target:{value:'fixture'}});
  fireEvent.click(screen.getByText('Submit Report'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t confirm');
  expect(notes).toHaveValue('fixture');
  fireEvent.click(screen.getByText('Submit Report'));
  expect(await screen.findByRole('status')).toHaveTextContent('Report submitted');
  fireEvent.keyDown(document,{key:'Escape'});
  await waitFor(() => expect(opener).toHaveFocus());
});

it('sends guests to sign-in before showing a reporting form', () => {
  auth.member=false;
  render(<Report/>);
  fireEvent.click(screen.getByText('Report a reply'));
  expect(screen.getByRole('link',{name:'Sign in to report this reply'})).toHaveAttribute('href',expect.stringContaining('/login?redirect='));
  expect(screen.queryByRole('radio')).toBeNull();
});
