import { useEffect, useState } from 'react';
import { ImageDown } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { drawArtifactCard, shareImage, type ArtifactCard, type CardSize } from '@/lib/artifact-card';
import { isShareCancellation } from '@/lib/share-studio';
import { bridgePrimary, bridgeSecondary } from './ToolBridge';

export function ShareCardButton({ card, label = 'Share as an image' }: { card: ArtifactCard; label?: string }) {
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState<CardSize>('story');
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [message, setMessage] = useState('');
  const signature = JSON.stringify(card);
  useEffect(() => {
    if (!open) return;
    let live = true; let url = '';
    setImage(null); setMessage('');
    drawArtifactCard(JSON.parse(signature) as ArtifactCard, size).then(blob => {
      if (!live) return;
      url = URL.createObjectURL(blob);
      setImage({ blob, url });
    }).catch(() => { if (live) setMessage('Couldn’t make the image. Try again.'); });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [open, size, signature]);
  async function share() {
    if (!image) return;
    try { if (!await shareImage(image.blob, `spellful-${card.kind}-${size}.png`)) setMessage('Press and hold the image to save it.'); }
    catch (error) { if (!isShareCancellation(error)) setMessage('Press and hold the image to save it.'); }
  }
  return <>
    <button type="button" className={bridgeSecondary + ' gap-2'} onClick={() => setOpen(true)}><ImageDown size={16} aria-hidden="true" />{label}</button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[92dvh] overflow-y-auto text-center">
      <DialogTitle>Share your card</DialogTitle>
      <DialogDescription>Only what you see here is in the image.</DialogDescription>
      <div role="group" aria-label="Image shape" className="flex justify-center gap-2">{([['story', 'Story 9:16'], ['portrait', 'Post 4:5']] as const).map(([value, text]) =>
        <button key={value} type="button" aria-pressed={size === value} onClick={() => setSize(value)} className="min-h-11 rounded-full border border-border px-4 text-sm aria-pressed:border-primary aria-pressed:bg-primary/15">{text}</button>)}</div>
      {image ? <img src={image.url} alt="Preview of your share card" className="mx-auto max-h-[52dvh] w-auto rounded-xl" style={{ WebkitTouchCallout: 'default' }} />
        : <p role="status" className="py-16 text-sm text-muted-foreground">{message || 'Making your image…'}</p>}
      {image && <><button type="button" className={bridgePrimary} onClick={() => void share()}>Share or save</button>
        <p role="status" className="min-h-5 text-sm text-muted-foreground">{message}</p></>}
    </DialogContent></Dialog>
  </>;
}
