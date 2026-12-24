/** One address per library entry: “St. John's Wort” lives at /herbs/st-johns-wort. */
export const herbSlug = (name: string) => name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const herbPath = (name: string) => '/herbs/' + herbSlug(name);
export const isHerbSlug = (slug: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);

export interface HerbEntry {
  id: number; name: string; aliases: string; category: string; element: string; planet: string; zodiac: string;
  magicalUses: string; spellTypes: string; bestTiming: string; moonPhase: string; notes: string; spellComponents: string;
  botanicalName: string; plantFamily: string; plantPart: string; region: string;
  identityWarning: string | null; safetyNotes: string | null; pregnancyCaution: boolean; petToxicity: boolean;
  drugInteractions: string | null; ingestionWarning: string | null; smokeWarning: string | null; topicalWarning: string | null;
  sourceLabel: string; traditionAttribution: string | null; correspondenceProvenance: string | null;
}
export interface HerbPageData { herb: HerbEntry; related: { name: string; magicalUses: string }[] }
