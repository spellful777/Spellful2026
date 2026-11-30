import { communityMentionsInText } from './community-mentions';

export const OWL_ID = 'spellful-community-owl';
export const OWL_AVATAR = '/assets/media/spellful-owl.webp';
export const mentionsOwl = (text: string) => communityMentionsInText(text).some(match => match[1].toLowerCase() === 'spellful');

// A question about the reporting process should get instructions, not open a case.
export function isOwlReport(text: string) {
  if (!mentionsOwl(text)) return false;
  const request = text.replace(/@spellful\b/ig, '').trim().replace(/^[,:!\s-]+/, '');
  if (/^(?:how|where|what|why|when|who)\b/i.test(request) || /\b(?:don't|do not|never)\s+(?:report|flag)\b/i.test(request)) return false;
  if (/\b(?:this (?:is|looks like) (?:spam|a scam|harassment)|(?:someone|they) (?:is|are) harassing me)\b/i.test(request)) return true;
  return /^(?:(?:hi|hey)[,! ]+)?(?:(?:please|can you|could you|i (?:want|need|would like) to)\s+)*(?:report|flag)\b/i.test(request)
    || /\b(?:please (?:report|flag)|report (?:this|that) (?:post|reply|comment))\b/i.test(request);
}
