import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5';

// This catches common threats and payment scams before posting. Reports still go to moderators.
const blocked = [
  /\b(?:kill yourself|go die|i(?: will|['’]ll) (?:kill|rape|hurt) (?:you|your family))\b/u,
  /\b(?:send|pay|wire)\b.{0,60}\b(?:gift cards?|bitcoin|crypto|money|cash app)\b.{0,80}\b(?:lift|remove|break)\b.{0,25}\b(?:curse|hex)\b/u,
  /\b(?:send|give|dm) me (?:your )?(?:password|seed phrase|verification code)\b/u,
];

function visible(node: DefaultTreeAdapterTypes.ChildNode): string {
  if ('value' in node) return node.value;
  return 'childNodes' in node ? node.childNodes.map(visible).join('') : ' ';
}

export const filterMessage = 'Please remove threats, harassment or requests for sensitive information or payment before sharing.';

export function blockedText(...fields: unknown[]) {
  return fields.some(field => {
    if (typeof field !== 'string' || !field) return false;
    const plain = parseFragment(field).childNodes.map(visible).join('');
    return [field, plain].some(text => {
      const normalized = text.normalize('NFKC').toLowerCase().replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ');
      return blocked.some(pattern => pattern.test(normalized));
    });
  });
}
