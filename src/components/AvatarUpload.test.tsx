import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { useState, type ComponentProps } from 'react';
import AvatarUpload from './AvatarUpload';
import { AVATAR_MAX_BYTES } from '@/lib/avatar-upload';

vi.mock('@/lib/native-api', () => ({ uploadedMediaUrl: (url: string) => url }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const original = '/assets/media/witch-hat.png';
const savedUrl = '/airo-assets/uploads/avatars/new-photo.jpg';
const photo = new File(['device-photo'], 'portrait.jpg', { type: 'image/jpeg' });

function mount(overrides: Partial<ComponentProps<typeof AvatarUpload>> = {}) {
  const onUploaded = vi.fn();
  const onBusyChange = vi.fn();
  function Editor() {
    const [image, setImage] = useState(original);
    return <AvatarUpload
      image={image}
      name="Luna"
      onBusyChange={onBusyChange}
      onUploaded={url => { setImage(url); onUploaded(url); }}
      {...overrides}
    />;
  }
  const view = render(<Editor />);
  return { ...view, onUploaded, onBusyChange };
}

it('uploads a device photo with the same picker from both controls and shows the saved image', async () => {
  let complete!: (response: Response) => void;
  const fetcher = vi.fn().mockReturnValue(new Promise<Response>(resolve => { complete = resolve; }));
  vi.stubGlobal('fetch', fetcher);
  const { onUploaded, onBusyChange } = mount();
  const picker = screen.getByLabelText('Select a profile photo from your device') as HTMLInputElement;
  const open = vi.spyOn(picker, 'click');
  fireEvent.click(screen.getByRole('button', { name: 'Choose a new profile photo' }));
  fireEvent.click(screen.getByRole('button', { name: 'Upload photo' }));
  expect(open).toHaveBeenCalledTimes(2);

  await userEvent.upload(picker, photo);
  expect(screen.getByRole('button', { name: 'Uploading photo…' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Choose a new profile photo' })).toBeDisabled();
  expect(picker.value).toBe('');
  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, request] = fetcher.mock.calls[0];
  expect(url).toBe('/api/account/avatar');
  expect(request.method).toBe('POST');
  expect(request.credentials).toBe('include');
  expect(request.body.get('avatar')).toBe(photo);
  expect(onUploaded).not.toHaveBeenCalled();
  expect(screen.getByRole('img')).toHaveAttribute('src', original);

  await act(async () => complete(Response.json({ url: savedUrl })));
  expect(await screen.findByRole('status')).toHaveTextContent('Profile photo saved.');
  expect(screen.getByRole('img')).toHaveAttribute('src', savedUrl);
  expect(onUploaded).toHaveBeenCalledExactlyOnceWith(savedUrl);
  expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
  expect(screen.getByRole('button', { name: 'Upload photo' })).toBeEnabled();
});

it('preserves the old photo on failure and allows the same file to be chosen again', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(new Response('<html>Unavailable</html>', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ url: savedUrl }));
  vi.stubGlobal('fetch', fetcher);
  const { onUploaded } = mount();
  const picker = screen.getByLabelText('Select a profile photo from your device') as HTMLInputElement;

  await userEvent.upload(picker, photo);
  expect(await screen.findByRole('alert')).toHaveTextContent('Your photo could not be saved. Please try again.');
  expect(onUploaded).not.toHaveBeenCalled();
  expect(screen.getByRole('img')).toHaveAttribute('src', original);
  expect(picker.value).toBe('');

  await userEvent.upload(picker, photo);
  expect(await screen.findByRole('status')).toHaveTextContent('Profile photo saved.');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(onUploaded).toHaveBeenCalledExactlyOnceWith(savedUrl);
});

it('disables both controls while the parent editor is saving', () => {
  mount({ disabled: true });
  expect(screen.getByRole('button', { name: 'Choose a new profile photo' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Upload photo' })).toBeDisabled();
  expect(screen.getByLabelText('Select a profile photo from your device')).toBeDisabled();
});

it('does not submit after the device picker is cancelled', () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  mount();
  fireEvent.change(screen.getByLabelText('Select a profile photo from your device'), { target: { files: [] } });
  expect(fetcher).not.toHaveBeenCalled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it.each([
  ['oversize', () => {
    const file = new File(['photo'], 'large.jpg', { type: 'image/jpeg' });
    Object.defineProperty(file, 'size', { value: AVATAR_MAX_BYTES + 1 });
    return file;
  }, '5 MB or smaller'],
  ['unsupported', () => new File(['photo'], 'phone.heic', { type: 'image/heic' }), 'JPG, PNG, WebP or GIF'],
] as const)('rejects an %s file without sending it', async (_label, file, message) => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  mount();
  fireEvent.change(screen.getByLabelText('Select a profile photo from your device'), { target: { files: [file()] } });
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Upload photo' })).toBeEnabled());
  expect(fetcher).not.toHaveBeenCalled();
});

it.each([
  [401, 'Your session expired. Sign in again to upload your photo.'],
  [403, 'Uploads are restricted for this account.'],
] as const)('reports a %s without claiming the photo was saved or prompting for Plus', async (status, message) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'Uploads are restricted for this account.' }, { status })));
  const { onUploaded } = mount();
  await userEvent.upload(screen.getByLabelText('Select a profile photo from your device'), photo);
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.queryByText(/Plus/)).not.toBeInTheDocument();
  expect(onUploaded).not.toHaveBeenCalled();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(screen.getByRole('img')).toHaveAttribute('src', original);
});
