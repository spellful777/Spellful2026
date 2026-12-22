import ZodiacIcon from '@/components/ZodiacIcon';

interface Placements {
  sunSign?: string | null;
  moonSign?: string | null;
  risingSign?: string | null;
}

export default function BigThreeSummary({ sunSign, moonSign, risingSign }: Placements) {
  const placements = [
    { label: 'Sun', sign: sunSign },
    { label: 'Moon', sign: moonSign },
    { label: 'Rising', sign: risingSign },
  ];
  if (!placements.some(({ sign }) => sign?.trim())) return null;

  return (
    <div className="overflow-x-auto rounded-2xl border border-primary/25 bg-card py-3">
      <dl aria-label="Astrological placements" className="grid min-w-max grid-cols-3 divide-x divide-border text-center">
        {placements.map(({ label, sign }) => (
          <div key={label} className="px-2">
            <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</dt>
            <dd className="mt-1 grid justify-items-center gap-1">
              <span className="grid size-10 place-items-center" aria-hidden="true">
                {sign && <ZodiacIcon sign={sign} size={40} />}
              </span>
              <span className="whitespace-nowrap text-sm font-medium leading-tight text-foreground">
                {sign?.trim() || <><span aria-hidden="true">—</span><span className="sr-only">Unspecified</span></>}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
