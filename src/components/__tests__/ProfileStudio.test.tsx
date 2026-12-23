import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import EditProfilePage from '@/pages/account/edit-profile';
import ProfileStudioPage from '@/pages/account/profile';
import { subscribeAvatarChanged } from '@/lib/profile-avatar-sync';

const member = { id: 'studio-owner', name: 'Sable', username: 'sable' };
vi.mock('@/lib/auth/auth-client', () => ({ useSession: () => ({ session: { user: member }, isPending: false, refetch: vi.fn() }) }));
vi.mock('@/lib/use-plus-entitlement', () => ({ useEntitlement: () => ({ data: { isPlus: false } }) }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function mount(identity = false, status = 200, saveResponse = async () => Response.json({ ok: true }), avatarFrame = '') {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/account/avatar' && init?.method === 'POST') return Response.json({ url: '/airo-assets/uploads/avatars/portrait.png' });
    if (url === '/api/profile/sable') return Response.json({ profile: {
      ...member, bio: 'A private note', bioVisibility: 'private', profileVisibility: 'public',
      coverPreset: 'cosmos', messagePermission: 'coven', invitePermission: 'nobody',
      avatarFrame,
    } }, { status });
    if (url === '/api/profile' && init?.method === 'PATCH') return saveResponse();
    return Response.json(init?.method === 'PATCH' ? { ok: true } : {});
  });
  vi.stubGlobal('fetch', fetcher);
  render(<HelmetProvider><MemoryRouter>{identity ? <EditProfilePage /> : <ProfileStudioPage />}</MemoryRouter></HelmetProvider>);
  return fetcher;
}

it('opens Look on the Studio route, marks the saved cover and filters a private bio in public preview', async () => {
  mount();
  expect(await screen.findByRole('button', { name: 'Cosmos' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Public' }));
  expect(screen.queryByText('A private note')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Live Preview/ })).toHaveAttribute('href', '/u/sable?preview=public');
});

it('opens Edit profile on identity and submits just the edited value', async () => {
  const fetcher = mount(true);
  const field = await screen.findByPlaceholderText('Tell your story…');
  fireEvent.change(field, { target: { value: 'Updated bio' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledWith('/api/profile', expect.objectContaining({
    method: 'PATCH', body: JSON.stringify({ bio: 'Updated bio' }),
  })));
  expect(await screen.findByRole('button', { name: 'Saved' })).toBeDisabled();
  expect(screen.getByRole('status')).toHaveTextContent('Profile changes saved.');
  fireEvent.change(field, { target: { value: 'Another unsaved edit' } });
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  expect(screen.getByRole('button', { name: 'Save Changes' })).toBeEnabled();
});

it.each([
  ['a rejected request', async () => Response.json({ ok: true }, { status: 503 })],
  ['an application error', async () => Response.json({ ok: false, error: 'Please check your profile details.' })],
  ['a network failure', async () => { throw new Error('Offline'); }],
])('keeps edits available without a saved confirmation after %s', async (_name, response) => {
  mount(true, 200, response);
  const field = await screen.findByPlaceholderText('Tell your story…');
  fireEvent.change(field, { target: { value: 'Keep this edit' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
  expect(await screen.findByRole('alert')).not.toBeEmptyDOMElement();
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  expect(field).toHaveValue('Keep this edit');
  expect(screen.getByRole('button', { name: 'Save Changes' })).toBeEnabled();
});

it('does not announce pending or newer edits as saved', async () => {
  let finishSave!: (response: Response) => void;
  const response = new Promise<Response>(resolve => { finishSave = resolve; });
  mount(true, 200, () => response);
  const field = await screen.findByPlaceholderText('Tell your story…');
  fireEvent.change(field, { target: { value: 'Submitted edit' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
  expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  fireEvent.change(field, { target: { value: 'Newer unsaved edit' } });
  finishSave(Response.json({ ok: true }));
  expect(await screen.findByRole('button', { name: 'Save Changes' })).toBeEnabled();
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  expect(field).toHaveValue('Newer unsaved edit');
});

it('lets a free member upload a photo in Profile Studio and immediately updates the preview', async () => {
  const fetcher = mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Profile picture' }));
  fireEvent.click(screen.getByRole('button', { name: 'Green' }));
  const changed = vi.fn();
  const disconnect = subscribeAvatarChanged(changed);
  try {
    const file = new File(['photo'], 'portrait.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Select a profile photo from your device'), { target: { files: [file] } });
    expect(await screen.findByText('Profile photo saved.')).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith('/api/account/avatar', expect.objectContaining({ method: 'POST' }));
    expect(changed).toHaveBeenCalledWith({ userId: member.id, image: '/airo-assets/uploads/avatars/portrait.png' });
    expect(screen.getByRole('button', { name: 'Green' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('img', { name: "Sable's profile photo" })).toHaveAttribute('src', '/airo-assets/uploads/avatars/portrait.png');
  } finally { disconnect(); }
});

it('previews an unsaved free hat and saves its canonical preset without changing other fields', async () => {
  const fetcher = mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Profile picture' }));
  const hat = screen.getByRole('button', { name: 'Green' });
  fireEvent.click(hat);
  expect(hat).toHaveAttribute('aria-pressed', 'true');
  const previews = screen.getAllByRole('img', { name: member.name });
  expect(previews.every(image => image.getAttribute('src')?.includes('avatars-default-hat-green-'))).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledWith('/api/profile', expect.objectContaining({
    method: 'PATCH', body: JSON.stringify({ avatarPreset: 'default-hat-green' }),
  })));
});

it('offers Retry after a failed owner lookup and keeps the editor closed', async () => {
  mount(true, 503);
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Save Changes' })).not.toBeInTheDocument();
});

it.each([
  ['changes a frame without changing the photo', 'amethyst', 'Emerald Oracle', 'emerald'],
  ['saves a free illustrated frame', 'amethyst', 'Lunar Cycle', 'lunar_cycle'],
  ['clears the saved frame', 'amethyst', 'None', ''],
])('%s only after the profile save succeeds', async (_name, initialFrame, label, nextFrame) => {
  let finishSave!: (response: Response) => void;
  const pending = new Promise<Response>(resolve => { finishSave = resolve; });
  const fetcher = mount(false, 200, () => pending, initialFrame);
  const changed = vi.fn();
  const disconnect = subscribeAvatarChanged(changed);
  try {
    fireEvent.click(await screen.findByRole('button', { name: 'Avatar Frame' }));
    const frame = screen.getByRole('button', { name: label });
    fireEvent.click(frame);
    expect(frame).toHaveAttribute('aria-pressed', 'true');
    expect(changed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledWith('/api/profile', expect.objectContaining({
      method: 'PATCH', body: JSON.stringify({ avatarFrame: nextFrame }),
    })));
    expect(changed).not.toHaveBeenCalled();
    finishSave(Response.json({ ok: true }));
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeDisabled();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({ userId: member.id, avatarFrame: nextFrame }));
  } finally { disconnect(); }
});

it('does not change saved feed appearances when a frame save is rejected', async () => {
  mount(false, 200, async () => Response.json({ error: 'Please try again.' }, { status: 503 }), 'amethyst');
  const changed = vi.fn();
  const disconnect = subscribeAvatarChanged(changed);
  try {
    fireEvent.click(await screen.findByRole('button', { name: 'Avatar Frame' }));
    fireEvent.click(screen.getByRole('button', { name: 'Emerald Oracle' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please try again.');
    expect(changed).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeEnabled();
  } finally { disconnect(); }
});
