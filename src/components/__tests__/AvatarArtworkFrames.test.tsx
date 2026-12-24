import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import AvatarWithFrame, { FRAME_DEFS } from '@/components/AvatarWithFrame';
import { ARTWORK_AVATAR_APERTURE, ARTWORK_FRAME_DEFS, artworkFrameSrc } from '@/lib/avatar-frames';
import { notifyAvatarChanged } from '@/lib/profile-avatar-sync';

afterEach(cleanup);

it.each(ARTWORK_FRAME_DEFS)('renders $label as a decorative overlay inside the existing avatar size', ({key}) => {
  const { container } = render(<AvatarWithFrame src="/uploads/member.png" alt="Member" size={44} frameKey={key} />);
  const portrait = screen.getByRole('img', { name: 'Member' });
  const overlay = container.querySelector('img[aria-hidden="true"]') as HTMLImageElement;
  expect(portrait).toHaveAttribute('src', '/uploads/member.png');
  expect(portrait.parentElement).toHaveStyle({ width: ARTWORK_AVATAR_APERTURE, height: ARTWORK_AVATAR_APERTURE });
  expect(overlay).toHaveAttribute('src', artworkFrameSrc(key));
  expect(overlay).toHaveAttribute('alt', '');
  expect(overlay).toHaveStyle({ pointerEvents: 'none', width: '100%', height: '100%' });
  expect(container.firstElementChild).toHaveStyle({ width: '54px', height: '54px' });
});

it('uses the same aperture ratio for container-fit avatars and falls back if an overlay fails', () => {
  const { container } = render(<AvatarWithFrame fitContainer alt="Member" frameKey="cosmic_prism" />);
  expect(container.firstElementChild).toHaveStyle({ width: '100%', height: '100%' });
  expect(screen.getByRole('img', { name: 'Member' }).parentElement).toHaveStyle({ width: ARTWORK_AVATAR_APERTURE });
  fireEvent.error(container.querySelector('img[aria-hidden="true"]')!);
  expect(container.querySelector('img[aria-hidden="true"]')).toBeNull();
  expect(screen.getByRole('img', { name: 'Member' }).parentElement).toHaveStyle({ width: 'calc(100% - 0px)' });
});

it('keeps the 15 legacy color frames and updates saved artwork without losing the portrait', () => {
  const { container } = render(<AvatarWithFrame userId="member" src="/uploads/member.png" alt="Member" frameKey="amethyst" size={44} />);
  expect(FRAME_DEFS).toHaveLength(23);
  expect(container.querySelector('[style*="--frame-amethyst"]')).not.toBeNull();
  act(() => notifyAvatarChanged({ userId: 'other', avatarFrame: 'coven_aura' }));
  expect(container.querySelector('img[aria-hidden="true"]')).toBeNull();
  act(() => notifyAvatarChanged({ userId: 'member', avatarFrame: 'coven_aura' }));
  expect(container.querySelector('img[aria-hidden="true"]')).toHaveAttribute('src', artworkFrameSrc('coven_aura'));
  expect(screen.getByRole('img', { name: 'Member' })).toHaveAttribute('src', '/uploads/member.png');
  act(() => notifyAvatarChanged({ userId: 'member', avatarFrame: '' }));
  expect(container.querySelector('img[aria-hidden="true"]')).toBeNull();
  expect(screen.getByRole('img', { name: 'Member' }).parentElement).toHaveStyle({ width: '44px' });
});
