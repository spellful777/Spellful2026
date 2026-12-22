import { communityMentionsInText, isOwlHandle } from './community-mentions';

export { OWL_ID, OWL_AVATAR } from './owl-identity';
export const mentionsOwl = (text: string) => communityMentionsInText(text).some(match => isOwlHandle(match[1]));

// A question about the reporting process should get instructions, not open a case.
export function isOwlReport(text: string) {
  if (!mentionsOwl(text)) return false;
  const request = text.replace(/@(?:spellful|spellbot|hexley)\b/ig, '').trim().replace(/^[,:!\s-]+/, '');
  if (/^(?:how|where|what|why|when|who)\b/i.test(request) || /\b(?:don't|do not|never)\s+(?:report|flag)\b/i.test(request)) return false;
  if (/\b(?:this (?:is|looks like) (?:spam|a scam|harassment)|(?:someone|they) (?:is|are) harassing me)\b/i.test(request)) return true;
  return /^(?:(?:hi|hey)[,! ]+)?(?:(?:please|can you|could you|i (?:want|need|would like) to)\s+)*(?:report|flag)\b/i.test(request)
    || /\b(?:please (?:report|flag)|report (?:this|that) (?:post|reply|comment))\b/i.test(request);
}
