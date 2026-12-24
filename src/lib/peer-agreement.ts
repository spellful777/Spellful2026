type Prompt = () => Promise<boolean>;
let prompt: Prompt | undefined;
let pending: Promise<boolean> | undefined;

/** The mounted agreement dialog answers for the signed-in member. */
export function provideAgreementPrompt(next: Prompt) {
  prompt = next;
  return () => { if (prompt === next) prompt = undefined; };
}

/** Simultaneous requests share one question. Without a dialog the answer is no. */
export function askForAgreement(): Promise<boolean> {
  pending ??= (prompt?.() ?? Promise.resolve(false)).catch(() => false).finally(() => { pending = undefined; });
  return pending;
}
