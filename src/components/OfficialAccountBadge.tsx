import badgeUrl from '@/assets/official-spellful-account.png';

export const officialAccountLabel = 'Official Spellful Account';

export function OfficialAccountBadge({ official }: { official?: boolean }) {
  if (official !== true) return null;
  return <img src={badgeUrl} alt={officialAccountLabel} title={officialAccountLabel}
    width={16} height={16} className="official-account-badge" />;
}
