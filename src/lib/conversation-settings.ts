export type ReplyPolicy = 'everyone' | 'coven' | 'closed';

export function validReplyPolicy(value: unknown): value is ReplyPolicy {
  return value === 'everyone' || value === 'coven' || value === 'closed';
}

export function replyPolicyLabel(value?: string | null) {
  if (value === 'closed') return 'Replies closed';
  if (value === 'coven') return 'Only Coven friends can reply';
  return 'Everyone who can view';
}
