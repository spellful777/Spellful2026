import badgeUrl from '@/assets/official-spellful-account.png';

export const officialAccountLabel = 'Official Spellful Account';

export function OfficialAccountBadge({ official }: { official?: boolean }) {
  if (official !== true) return null;
  return <img src={badgeUrl} alt={officialAccountLabel} title={officialAccountLabel}
    width={20} height={20} className="ml-1 inline-block size-5 shrink-0 align-text-bottom object-contain" />;
}
