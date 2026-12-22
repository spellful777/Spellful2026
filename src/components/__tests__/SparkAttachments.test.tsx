import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SparkAttachments, useSparkAttachments } from '@/components/SparkAttachments';

const limits = { photos: 4, photoBytes: 10 * 1024 * 1024, videoBytes: 50 * 1024 * 1024, videoSeconds: 30 };

function Composer() {
  const attachments = useSparkAttachments(true);
  return <><textarea aria-label="Post text" defaultValue="Keep my post draft" />
    <SparkAttachments attachments={attachments} disabled={false} /></>;
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('recovers a disabled composer when uploads become available without losing the draft', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ ...limits, enabled: false }))
    .mockResolvedValueOnce(Response.json({ ...limits, enabled: true }));
  vi.stubGlobal('fetch', fetcher);
  render(<Composer />);
  const retry = await screen.findByRole('button', { name: 'Try uploads again' });
  expect(screen.getByRole('button', { name: 'Photos' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Video' })).toBeDisabled();
  fireEvent.click(retry);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Photos' })).toBeEnabled());
  expect(screen.getByRole('button', { name: 'Video' })).toBeEnabled();
  expect(screen.queryByText('Photo and video uploads are temporarily unavailable.')).not.toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Post text' })).toHaveValue('Keep my post draft');
  expect(fetcher).toHaveBeenLastCalledWith(expect.stringMatching(/\/api\/community\/spark-media\/config$/),
    expect.objectContaining({ credentials: 'include', cache: 'no-store' }));
});

it('offers a real retry after a failed capability request', async () => {
  const fetcher = vi.fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json({ ...limits, enabled: true }));
  vi.stubGlobal('fetch', fetcher);
  render(<Composer />);
  fireEvent.click(await screen.findByRole('button', { name: 'Try uploads again' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Photos' })).toBeEnabled());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('rechecks an unavailable composer when its connection returns', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ ...limits, enabled: false }))
    .mockResolvedValueOnce(Response.json({ ...limits, enabled: true }));
  vi.stubGlobal('fetch', fetcher);
  render(<Composer />);
  await screen.findByRole('button', { name: 'Try uploads again' });
  fireEvent(window, new Event('online'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Video' })).toBeEnabled());
});

it('keeps both media buttons disabled for an invalid capability response', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ enabled: true })));
  render(<Composer />);
  await screen.findByRole('button', { name: 'Try uploads again' });
  expect(screen.getByRole('button', { name: 'Photos' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Video' })).toBeDisabled();
});
