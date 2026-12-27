import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5';

// These catch clear cases before posting. Reports still go to moderators.
// Keep them narrow: talk about curses, sex magic, history or being targeted by abuse must still get through.
const slurs = String.raw`n[i1!]gg(?:er|a)s?|k[i1!]kes?|sp[i1!]cs|wetbacks?|chinks?(?! (?:of|in)\b)|gooks?|ragheads?|sandn[i1!]ggers?|tr[a4]nn(?:y|ies)|f[a4]gg?[o0]ts?(?! of\b)`;
const blocked = [
  /\b(?:kill yourself|go die|i(?: will|['’]ll) (?:kill|rape|hurt) (?:you|your family))\b/u,
  /\b(?:send|pay|wire)\b.{0,60}\b(?:gift cards?|bitcoin|crypto|money|cash app)\b.{0,80}\b(?:lift|remove|break)\b.{0,25}\b(?:curse|hex)\b/u,
  /\b(?:send|give|dm) me (?:your )?(?:password|seed phrase|verification code)\b/u,
  new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${slurs})(?![\p{L}\p{N}])`, 'u'),
  /\b(?:kys|you should (?:kill yourself|die)|hope you die)\b/u,
  /(?:^|[.!?] ?|\b(?:we should|we must|let['’]s|time to|please|go) )(?:gas|exterminate|lynch|kill) (?:all )?(?:the |those )?(?:jews|muslims|christians|blacks|gays|lesbians|immigrants|trans people|disabled people)\b/u,
  /\b(?:heil hitler|sieg heil)\b/u,
  /\b(?:send|trade|sell(?:ing)?|buy) (?:me )?(?:your |my )?(?:nudes?|dick pics?)\b/u,
  /\b(?:free|watch|live|hardcore|amateur) (?:porn|xxx|sex cams?)\b/u,
  /\b(?:child|kid|kiddie|teen|underage|preteen) (?:porn|nudes?|sex videos?)\b/u,
];

function visible(node: DefaultTreeAdapterTypes.ChildNode): string {
  if ('value' in node) return node.value;
  return 'childNodes' in node ? node.childNodes.map(visible).join('') : ' ';
}

export const filterMessage = 'Please remove threats, slurs, sexual content or requests for sensitive information or payment before sharing.';

/** Usernames have no spaces, so look inside them too. */
const slurInName = /n[i1]gg(?:er|a)|f[a4]gg[o0]t|k[i1]ke(?!s?[a-z])|tr[a4]nn(?:y|ies)|wetback|raghead|h[i1]tler/u;
export const blockedName = (name: string) => slurInName.test(name.normalize('NFKC').toLowerCase());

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
