import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it } from 'vitest';
import { SparkByline, type SparkAuthor } from '@/components/SparkByline';
import { SparkThreadAuthor } from '@/components/SparkThreadAuthor';
import { notifyAvatarChanged } from '@/lib/profile-avatar-sync';

afterEach(cleanup);

const createdAt = '2026-11-30T22:00:00.000Z';
const member: SparkAuthor = {
  userId: 'member-1', authorName: 'Sable', authorUsername: 'sable',
  authorImage: '/uploads/sable.png', authorFrame: 'amethyst', authorPreset: null,
};
const anotherMember: SparkAuthor = {
  userId: 'member-2', authorName: 'Willow', authorUsername: 'willow',
  authorImage: null, authorFrame: 'golden', authorPreset: 'default-hat-green',
};

function Authors({ author = member }: { author?: SparkAuthor }) {
  return <MemoryRouter>
    <section aria-label="Post author"><SparkByline author={author} createdAt={createdAt} /></section>
    <section aria-label="Reply author"><SparkThreadAuthor author={{ ...author, createdAt }} /></section>
    <section aria-label="Another member"><SparkThreadAuthor author={{ ...anotherMember, createdAt }} /></section>
  </MemoryRouter>;
}

function ringStyles(region: HTMLElement): string[] {
  return Array.from(region.querySelectorAll<HTMLElement>('[style]'))
    .map(node => node.style.border)
    .filter(border => border.includes('--frame-'));
}

function expectFrame(region: string, frame: string | null) {
  const rings = ringStyles(screen.getByRole('region', { name: region }));
  expect(rings).toHaveLength(frame ? 1 : 0);
  if (frame) expect(rings[0]).toContain(`--frame-${frame}`);
}

it('renders the saved frame consistently on posts and replies, including preset avatars', () => {
  render(<Authors />);
  expectFrame('Post author', 'amethyst');
  expectFrame('Reply author', 'amethyst');
  expectFrame('Another member', 'golden');
  const image = within(screen.getByRole('region', { name: 'Another member' })).getByRole('presentation', { hidden: true });
  expect(image).toHaveAttribute('src', expect.stringContaining('avatars-default-hat-green-'));
});

it('updates only the matching member after a saved frame change, including removal', () => {
  render(<Authors />);
  act(() => notifyAvatarChanged({ userId: member.userId!, avatarFrame: 'emerald' }));
  expectFrame('Post author', 'emerald');
  expectFrame('Reply author', 'emerald');
  expectFrame('Another member', 'golden');
  act(() => notifyAvatarChanged({ userId: member.userId!, avatarFrame: '' }));
  expectFrame('Post author', null);
  expectFrame('Reply author', null);
  expectFrame('Another member', 'golden');
});

it('uses newer server profile values after a local saved frame update', async () => {
  const view = render(<Authors />);
  act(() => notifyAvatarChanged({ userId: member.userId!, avatarFrame: 'emerald' }));
  expectFrame('Post author', 'emerald');
  view.rerender(<Authors author={{ ...member, authorFrame: 'crimson' }} />);
  await waitFor(() => {
    expectFrame('Post author', 'crimson');
    expectFrame('Reply author', 'crimson');
  });
});
