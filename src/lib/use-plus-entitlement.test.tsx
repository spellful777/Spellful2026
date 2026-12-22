import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useEntitlement } from './use-plus-entitlement';

const session = vi.hoisted(() => vi.fn());
vi.mock('@/lib/auth/auth-client', () => ({ useSession: session }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('waits for a settled guest session before showing a membership link', () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  session.mockReturnValue({ session: null, isPending: true });
  const hook = renderHook(useEntitlement);
  expect(hook.result.current.canExplorePlus).toBe(false);
  session.mockReturnValue({ session: null, isPending: false, error: { status: 503 } });
  hook.rerender();
  expect(hook.result.current.canExplorePlus).toBe(false);
  session.mockReturnValue({ session: null, isPending: false });
  hook.rerender();
  expect(hook.result.current.canExplorePlus).toBe(true);
  expect(fetcher).not.toHaveBeenCalled();
});

it.each([
  ['free', { isPlus: false }, 200, true],
  ['paid', { isPlus: true }, 200, false],
  ['grace period', { isPlus: true, isGracePeriod: true }, 200, false],
  ['unavailable', { error: 'UNAVAILABLE' }, 503, false],
  ['incomplete', {}, 200, false],
])('handles a %s membership response', async (_label, body, status, expected) => {
  session.mockReturnValue({ session: { user: { id: 'reader' } }, isPending: false });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body, { status: Number(status) })));
  const { result } = renderHook(useEntitlement);
  expect(result.current.canExplorePlus).toBe(false);
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.canExplorePlus).toBe(expected);
});

it('ignores an old free-member response after switching accounts', async () => {
  let resolveOld!: (response: Response) => void;
  const fetcher = vi.fn()
    .mockReturnValueOnce(new Promise<Response>(resolve => { resolveOld = resolve; }))
    .mockResolvedValueOnce(Response.json({ isPlus: true }));
  vi.stubGlobal('fetch', fetcher);
  session.mockReturnValue({ session: { user: { id: 'first' } }, isPending: false });
  const hook = renderHook(useEntitlement);
  session.mockReturnValue({ session: { user: { id: 'second' } }, isPending: false });
  hook.rerender();
  await waitFor(() => expect(hook.result.current.data.isPlus).toBe(true));
  await act(async () => { resolveOld(Response.json({ isPlus: false })); });
  expect(hook.result.current.canExplorePlus).toBe(false);
  expect(hook.result.current.data.isPlus).toBe(true);
});
