import { TriangleAlert } from 'lucide-react';
import type { HerbEntry } from '@/lib/herb-page';

/** Every recorded caution for one herb. Shown in the library and on the herb’s own page. */
export function HerbSafety({ herb }: { herb: HerbEntry }) {
  const warnings = [
    herb.pregnancyCaution && { icon: '🤰', label: 'Pregnancy caution', detail: herb.ingestionWarning ?? 'Avoid during pregnancy. Consult a healthcare provider.' },
    herb.petToxicity && { icon: '🐾', label: 'Pet toxicity', detail: 'May be toxic to cats, dogs, or other pets. Keep out of reach of animals.' },
    herb.drugInteractions && { icon: '💊', label: 'Drug interactions', detail: herb.drugInteractions },
    herb.ingestionWarning && !herb.pregnancyCaution && { icon: '⚠', label: 'Ingestion warning', detail: herb.ingestionWarning },
    herb.smokeWarning && { icon: '💨', label: 'Smoke / inhalation', detail: herb.smokeWarning },
    herb.topicalWarning && { icon: '🖐', label: 'Topical use', detail: herb.topicalWarning },
    herb.identityWarning && { icon: '🔍', label: 'Identity warning', detail: herb.identityWarning },
  ].filter(Boolean) as { icon: string; label: string; detail: string }[];

  if (!warnings.length && !herb.safetyNotes) return null;

  const isHighRisk = herb.pregnancyCaution || herb.petToxicity || !!herb.drugInteractions ||
    (herb.ingestionWarning?.toUpperCase().includes('TOXIC') ?? false);

  return (
    <div className="rounded-xl p-4 mb-5"
      style={{
        background: isHighRisk ? 'hsl(var(--herb-warning) / 0.07)' : 'hsl(var(--herb-historical) / 0.07)',
        border: `1px solid ${isHighRisk ? 'hsl(var(--herb-warning) / 0.3)' : 'hsl(var(--herb-historical) / 0.3)'}`,
      }}>
      <p className="text-xs font-semibold mb-3 flex items-center gap-1.5"
        style={{ color: isHighRisk ? 'hsl(var(--herb-warning))' : 'hsl(var(--herb-historical))', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
        <TriangleAlert aria-hidden="true" size={14} /> Safety Lens
      </p>
      {herb.safetyNotes && (
        <p className="text-sm mb-3 leading-relaxed" style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)', fontWeight: 300 }}>{herb.safetyNotes}</p>
      )}
      {warnings.length > 0 && (
        <div className="flex flex-col gap-2">
          {warnings.map((w) => (
            <div key={w.label} className="flex gap-2 text-xs" style={{ fontFamily: 'var(--font-sans)' }}>
              <span className="shrink-0 mt-0.5">{w.icon}</span>
              <div>
                <span className="font-semibold" style={{ color: 'hsl(var(--foreground))' }}>{w.label}: </span>
                <span style={{ color: 'hsl(var(--muted-foreground))' }}>{w.detail}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs mt-3 italic" style={{ color: 'hsl(var(--muted-foreground))', fontFamily: 'var(--font-sans)' }}>
        This is not medical advice. Consult a qualified healthcare provider for health decisions.
      </p>
    </div>
  );
}
