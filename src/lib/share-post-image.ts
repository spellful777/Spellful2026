import { Capacitor } from '@capacitor/core';
import { downloadBlob, generateShareCard } from './share-canvas';

export async function sharePostImage(postId: number): Promise<string> {
  const response = await fetch('/api/community/posts/' + postId + '/link-preview', {cache: 'no-store'});
  if (!response.ok) throw Error('Public preview unavailable');
  const preview = await response.json();
  if (!preview?.title || !preview.description) throw Error('Public preview unavailable');
  const blob = await generateShareCard({format: 'square', title: preview.title, description: preview.description});
  const name = 'spellful-post-' + postId + '.png';
  if (Capacitor.isNativePlatform()) {
    const [{Directory, Filesystem}, {Share}] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    const path = crypto.randomUUID() + '-' + name;
    const {uri} = await Filesystem.writeFile({directory: Directory.Cache, path, data});
    try { await Share.share({files: [uri]}); } finally { await Filesystem.deleteFile({directory: Directory.Cache, path}); }
    return '';
  }
  const files = [new File([blob], name, {type: 'image/png'})];
  if (navigator.canShare?.({files})) {
    await navigator.share({files});
    return '';
  }
  downloadBlob(blob, name);
  return 'Image downloaded. Select it when creating your Instagram post.';
}
