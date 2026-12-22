// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import direct from '../api/messages/[id]/report/POST';
import community from '../api/community/reports/POST';

const mocks = vi.hoisted(() => ({
  save: vi.fn(async () => [{ insertId: 1 }]),
  access: vi.fn(async () => ({ msg: { senderId: 'other', conversationId: 1 } })),
  contribution: vi.fn(),
  post: vi.fn(),
}));
vi.mock('./auth-session.js', () => ({getAuthSession: async () => ({user: {id:'viewer'}})}));
vi.mock('../db/client.js', () => ({ db: { execute: mocks.save } }));
vi.mock('./dm-access.js', () => ({ messageAccess: mocks.access }));
vi.mock('./peer-metrics.js', () => ({ safetyCount: vi.fn() }));
vi.mock('./peer-safety.js', () => ({ reportContribution: mocks.contribution }));
vi.mock('./owl-report.js', () => ({ receiveOwlReport: mocks.post }));

beforeEach(() => { vi.clearAllMocks(); });

async function submit(targetType: string, details: unknown) {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const req = {
    body: { targetType, targetId: 1, reason: 'spam', details },
    params: { id: '1' },
  } as unknown as Request<{id: string}>;
  if (targetType === 'dm') await direct(req, res as unknown as Response);
  else await community(req, res as unknown as Response);
  return res;
}

it.each(['dm', 'group_message', 'guestbook', 'post'])('rejects malformed or overlong %s report notes before recording a case', async type => {
  for (const invalid of ['x'.repeat(501), 123, {}]) {
    expect((await submit(type, invalid)).status).toHaveBeenCalledWith(400);
  }
  expect(mocks.access).not.toHaveBeenCalled();
  expect(mocks.save).not.toHaveBeenCalled();
  expect(mocks.contribution).not.toHaveBeenCalled();
  expect(mocks.post).not.toHaveBeenCalled();

  const atLimit = 'x'.repeat(500);
  const res = await submit(type, atLimit);
  if (type === 'dm') {
    expect(mocks.access).toHaveBeenCalledWith('viewer', 1, 'preview');
    expect(res.status).toHaveBeenCalledWith(201);
    expect(mocks.save).toHaveBeenCalledOnce();
  } else if (type === 'post') {
    expect(mocks.post).toHaveBeenCalledWith(res, expect.objectContaining({details:atLimit}));
  } else {
    expect(mocks.contribution).toHaveBeenCalledWith(res, 'viewer', type, 1, 'spam', atLimit);
  }
});
