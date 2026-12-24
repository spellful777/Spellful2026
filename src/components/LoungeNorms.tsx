const norms = [
  ['Beginners belong here.', 'No question is too basic.'],
  ['Ask before you read.', 'No unsolicited readings, diagnoses or predictions.'],
  ['No one here will DM you about a curse.', 'Anyone who asks for money to remove one is a scammer. Report them.'],
  ['Many paths, one table.', 'Share yours without correcting someone else’s.'],
  ['Credit your sources', 'and respect closed practices.'],
  ['What’s shared here stays here.', 'Ask before screenshotting.'],
] as const;

export function LoungeNorms({ open = false }: { open?: boolean }) {
  return <details open={open} className="rounded-2xl border border-primary/30 bg-card p-4">
    <summary className="min-h-8 cursor-pointer font-heading text-xl text-foreground">Welcome to the Lounge 🌙</summary>
    <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
      {norms.map(([lead, rest]) => <li key={lead}><strong className="text-foreground">{lead}</strong> {rest}</li>)}
    </ol>
    <p className="mt-3 text-sm text-muted-foreground">Something feel off? Tap ••• to report or block.</p>
  </details>;
}
