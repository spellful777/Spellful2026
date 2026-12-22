// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { inboxReadiness } from './inbox-readiness';

describe('inbox migration readiness', () => {
  it.each(['/health','/conversations/5/messages', '/GROUPS/3/invite', '/messages/51', '/keys',
    '/account/privacy-settings', '/profile/', '/push/test', '/stream/messages', '/admin/messaging/reports'])(
    'keeps %s closed on an incomplete upgrade', async path => {
      const next = vi.fn();
      const res = { status: vi.fn().mockReturnThis(), set: vi.fn().mockReturnThis(), json: vi.fn() };
      await inboxReadiness(async () => false)({ path, method: 'PATCH' } as Request, res as unknown as Response, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(503);
      expect(res.set).toHaveBeenCalledWith('Cache-Control', 'no-store');
    });
  it('allows an unrelated route during an inbox outage', async () => {
    const next = vi.fn();
    await inboxReadiness(async () => false)({ path: '/horoscope/today' } as Request, {} as Response, next);
    expect(next).toHaveBeenCalledOnce();
  });
  it('only forwards a pending read after the upgrade finishes', async () => {
    const next = vi.fn();
    let complete!: (ok: boolean) => void;
    const pending = new Promise<boolean>(resolve => { complete = resolve; });
    const read = inboxReadiness(() => pending)({ path: '/conversations' } as Request, {} as Response, next);
    expect(next).not.toHaveBeenCalled();
    complete(true);
    await read;
    expect(next).toHaveBeenCalledOnce();
  });
});
