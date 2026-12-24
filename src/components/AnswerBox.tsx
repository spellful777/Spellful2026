import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { holdIntent } from '@/lib/guest-intent';
import { joinPath } from '@/lib/join-path';
import { questionChips } from '@/lib/question-chips';
import { bridgePrimary } from './ToolBridge';

const LIMIT = 280;

/** Lets a guest write first. The answer waits on this device until they join and confirm it. */
export function AnswerBox({ postId, question }: { postId: number; question: string }) {
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();
  const id = useId();
  const chips = questionChips(question);
  const length = Array.from(text.trim()).length;
  function next(event: React.FormEvent) {
    event.preventDefault();
    if (!length || length > LIMIT) return;
    if (!holdIntent({ kind: 'reply', postId, body: text.trim(), token: crypto.randomUUID() })) { setFailed(true); return; }
    navigate(joinPath('/community/post/' + postId, 'answer'));
  }
  return <form onSubmit={next} className="mt-3 space-y-3">
    {chips.length > 0 && <div className="flex flex-wrap gap-2" role="group" aria-label="Quick answers">{chips.map(chip =>
      <button key={chip} type="button" aria-pressed={text === chip} onClick={() => setText(chip)}
        className="min-h-11 rounded-full border border-primary/40 px-4 text-sm text-foreground aria-pressed:bg-primary/20">{chip}</button>)}</div>}
    <label htmlFor={id} className="sr-only">Your answer</label>
    <textarea id={id} rows={2} value={text} onChange={event => setText(event.target.value)} placeholder={chips.length ? 'Or say it your way…' : 'Write a reply…'}
      className="w-full rounded-xl border border-border bg-muted px-3 py-2 text-base text-foreground" />
    {length > LIMIT && <p role="alert" className="text-sm">Keep it to {LIMIT} characters.</p>}
    {failed && <p role="alert" className="text-sm">Your browser blocked saving this answer. Join first, then reply.</p>}
    <button className={bridgePrimary} disabled={!length || length > LIMIT}>Post my answer</button>
    <p className="text-xs text-muted-foreground">Next, a free account by email. Nothing posts until you confirm it.</p>
  </form>;
}
