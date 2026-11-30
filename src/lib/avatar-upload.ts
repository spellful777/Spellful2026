export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif';
export const AVATAR_UPLOAD_HINT = 'JPG, PNG, WebP or GIF · up to 5 MB. Your photo is centered to fit your avatar.';

const supportedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

/** Both account editors use the same device upload contract. The server checks
 * the active membership and decodes the image before saving it. */
export async function uploadProfileAvatar(file: File): Promise<string> {
  if (file.size === 0) throw new Error('This photo is empty. Choose another image.');
  if (file.size > AVATAR_MAX_BYTES) throw new Error('Choose a photo that is 5 MB or smaller.');
  if (!supportedTypes.has(file.type.toLowerCase())
    && !(file.type === '' && /\.(jpe?g|png|webp|gif)$/i.test(file.name))) {
    throw new Error('Choose a JPG, PNG, WebP or GIF photo.');
  }

  const body = new FormData();
  body.append('avatar', file);
  let response: Response;
  try {
    response = await fetch('/api/account/avatar', { method: 'POST', body, credentials: 'include' });
  } catch {
    throw new Error('Your photo could not be uploaded. Check your connection and try again.');
  }
  const data = await response.json().catch(() => null) as { url?: string; error?: string; code?: string } | null;
  if (response.status === 401) throw new Error('Your session expired. Sign in again to upload your photo.');
  if (response.status === 403 || data?.code === 'PLUS_REQUIRED') {
    throw new Error('Custom photo uploads require an active Spellful Plus membership.');
  }
  if (!response.ok || typeof data?.url !== 'string' || !data.url) {
    throw new Error(data?.error || 'Your photo could not be saved. Please try again.');
  }
  return data.url;
}
