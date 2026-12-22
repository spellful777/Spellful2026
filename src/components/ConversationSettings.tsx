import { useState } from 'react';
import { replyPolicyLabel, validReplyPolicy, type ReplyPolicy } from '@/lib/conversation-settings';

type Props = {
  policy: ReplyPolicy; allow: boolean; audience: string;
  onPolicy: (value: ReplyPolicy) => void; onAllow: (value: boolean) => void;
};
export function ConversationSettings({ policy, allow, audience, onPolicy, onAllow }: Props) {
  const differs = policy !== 'everyone' || allow !== (audience === 'public');
  return <details className="conversation-settings rounded-lg border border-border px-3 text-sm"
    onFocusCapture={event => {
      const control = event.target;
      if (!control.matches('select:focus-visible, input:focus-visible')) return;
      const bounds = control.getBoundingClientRect();
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      if (bounds.top < top + 56 || bounds.bottom > bottom - 60) {
        control.scrollIntoView({block:'center',behavior:'instant'});
      }
    }}>
    <summary className="min-h-11 cursor-pointer py-3">Conversation settings
      {differs && <small className="block text-muted-foreground">{replyPolicyLabel(policy)} · {allow ? 'Reshares on' : 'Reshares off'}</small>}
    </summary>
    <label className="grid gap-1">Who can reply
      <select className="min-h-11 rounded bg-card px-2" value={policy} onChange={e => { if (validReplyPolicy(e.target.value)) onPolicy(e.target.value); }}>
        <option value="everyone">Everyone who can view</option><option value="coven">My Coven</option><option value="closed">Replies closed</option>
      </select>
    </label>
    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" role="switch" checked={allow} onChange={e => onAllow(e.target.checked)} />Allow quotes and reshares</label>
    {audience === 'public' && <p className="pb-3 text-xs text-muted-foreground">Anyone can still open a link to a public post.</p>}
  </details>;
}

export function EditConversation({post, onDone}: {post: {id:number; replyPolicy?:string | null; audience:string|null; allowReshares?:boolean}; onDone:()=>void}) {
  const [policy,setPolicy] = useState<ReplyPolicy>(validReplyPolicy(post.replyPolicy) ? post.replyPolicy : 'everyone');
  const [audience,setAudience] = useState(post.audience ?? 'coven');
  const [allow,setAllow] = useState(post.allowReshares ?? post.audience === 'public');
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  async function save() {
    setSaving(true); setError('');
    try {
      const result = await fetch('/api/community/posts/'+post.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({audience,replyPolicy:policy,allowReshares:allow})});
      if (!result.ok) throw Error();
      onDone();
    } catch { setError('Couldn’t save your settings. Try again.'); }
    finally { setSaving(false); }
  }
  return <section aria-label="Edit conversation" className="grid gap-3 rounded-lg border border-border p-3">
    <label>Audience <select className="min-h-11 bg-card" value={audience} onChange={e=>setAudience(e.target.value)}><option value="public">Public</option><option value="coven">Coven</option></select></label>
    <ConversationSettings policy={policy} allow={allow} audience={audience} onPolicy={setPolicy} onAllow={setAllow}/>
    <button className="social-primary" disabled={saving} onClick={save}>Save settings</button><button onClick={onDone}>Cancel</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}
