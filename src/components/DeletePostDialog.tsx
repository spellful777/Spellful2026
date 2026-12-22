import { useState } from 'react';
import { Button } from './ui/button';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogTitle,
} from './ui/alert-dialog';

export function DeletePostDialog({ postId, onCancel, onDeleted }: {
  postId: number;
  onCancel: () => void;
  onDeleted: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const response = await fetch(`/api/community/posts/${postId}`, { method: 'DELETE' });
      if (!response.ok && response.status !== 404) throw Error();
      onDeleted();
    } catch {
      setError('Your post could not be deleted. Try again.');
      setPending(false);
    }
  }
  return <AlertDialog open onOpenChange={open => { if (!open && !pending) onCancel(); }}>
    <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-xl">
      <AlertDialogTitle>Delete post?</AlertDialogTitle>
      <AlertDialogDescription>This permanently removes this post and its replies.</AlertDialogDescription>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending} className="min-h-11">Cancel</AlertDialogCancel>
        <Button variant="destructive" disabled={pending} className="min-h-11" onClick={remove}>
          {pending ? 'Deleting…' : 'Delete post'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
