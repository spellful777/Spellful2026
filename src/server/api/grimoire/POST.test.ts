// @vitest-environment node
import type { Request, Response } from 'express';
import { expect, it, vi } from 'vitest';
import { encryptDreamEntry, generateVaultKey } from '@/lib/dream-crypto';

const { values } = vi.hoisted(() => ({ values: vi.fn(async () => [{ insertId: 7 }]) }));
vi.mock('../../db/client.js', () => ({ db: { insert: () => ({ values }) } }));
vi.mock('../../lib/auth-session.js', () => ({ getAuthSession: async () => ({ user: { id: 'dreamer' } }) }));
import createEntry from './POST';

async function save(body: object) {
  const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
  await createEntry({ body } as Request, res as unknown as Response);
  return res;
}

it('saves the payload produced by the dream editor with the plaintext column empty', async () => {
  const encrypted = await encryptDreamEntry('Title', 'Dream body', '', '', '', await generateVaultKey());
  const response = await save({ type: 'dream', ...encrypted });
  expect(response.status).toHaveBeenCalledWith(201);
  expect(values).toHaveBeenCalledWith(expect.objectContaining({ userId: 'dreamer', content: '', metadata: encrypted.metadata }));
});

it.each([
  { type: 'tarot', content: '' },
  { type: 'dream', content: '' },
  { type: 'dream', content: '', metadata: { enc: true } },
])('rejects blank entries without a complete encrypted dream payload', async body => {
  const response = await save({ title: 'Title', ...body });
  expect(response.status).toHaveBeenCalledWith(400);
});
