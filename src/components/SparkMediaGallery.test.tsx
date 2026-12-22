import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { CANDLELIGHT_GIF } from '@/lib/spark-comments';
import { ReplyGif } from './ReplyGif';
import { PermalinkPhoto, SparkMediaGallery } from './SparkMediaGallery';

it('opens the selected attachment, closes on Escape and restores focus', async () => {
  render(<SparkMediaGallery permalink media={[{ id: 'first', kind: 'photo' }, { id: 'second', kind: 'photo' }]} />);
  const trigger = screen.getByRole('button', { name: 'Open Post photo 2' });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = await screen.findByRole('dialog', { name: 'Post photo 2' });
  expect(within(dialog).getByRole('img')).toHaveAttribute('src', '/api/community/spark-media/second');
  fireEvent.keyDown(dialog, { key: 'Escape' });
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('opens a standalone legacy photo without changing regular feed links', () => {
  render(<><PermalinkPhoto src="/uploads/moon.jpg" /><SparkMediaGallery media={[{ id: 'moon', kind: 'photo' }]} /></>);
  expect(screen.getByRole('link', { name: 'Open Post photo 1' })).toHaveAttribute('target', '_blank');
  fireEvent.click(screen.getByRole('button', { name: 'Open Post photo 1' }));
  expect(within(screen.getByRole('dialog')).getByRole('img')).toHaveAttribute('src', '/uploads/moon.jpg');
});

it('keeps GIFs still during hydration and applies the motion preference after mount', () => {
  const gif = <ReplyGif url={CANDLELIGHT_GIF} />;
  expect(renderToStaticMarkup(gif)).toContain('candlelight-still.png');
  render(gif);
  expect(screen.getByRole('img')).toHaveAttribute('src', CANDLELIGHT_GIF);
  fireEvent.click(screen.getByRole('button', { name: 'Pause Flickering candlelight' }));
  expect(screen.getByRole('img')).toHaveAttribute('src', '/assets/media/candlelight-still.png');
});
