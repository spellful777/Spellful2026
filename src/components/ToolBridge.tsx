import type { ReactNode } from 'react';

/** The one prompt that follows a result: a tap to join the conversation, and a way to keep what you made. */
export function ToolBridge({ title, note, chips = [], onChip, children }: {
  title: ReactNode; note?: ReactNode; chips?: readonly string[]; onChip?: (chip: string) => void; children: ReactNode;
}) {
  return <section aria-label="What next" className="rounded-2xl border border-primary/40 bg-background p-5 text-center">
    <h3 className="font-heading text-2xl text-foreground">{title}</h3>
    {note && <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{note}</p>}
    {chips.length > 0 && <div className="mt-3 flex flex-wrap justify-center gap-2">{chips.map(chip =>
      <button key={chip} type="button" onClick={() => onChip?.(chip)}
        className="min-h-11 rounded-full border border-primary/40 px-4 text-sm text-foreground hover:bg-primary/10 focus-visible:outline focus-visible:outline-primary">{chip}</button>)}</div>}
    <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">{children}</div>
  </section>;
}
export const bridgePrimary = 'inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:opacity-60';
export const bridgeSecondary = 'inline-flex min-h-11 items-center justify-center px-3 text-sm text-primary underline underline-offset-4';
