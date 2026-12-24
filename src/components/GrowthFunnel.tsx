type Event = { metric: string; n: number };
type Cohort = { cohort: number; n: number };
export interface GrowthCohorts { firstContribution: Cohort; weekReturn: Cohort }

const of = (n: number, total: number) => total ? `${n} of ${total} (${Math.round(n / total * 100)}%)` : `${n} of 0`;

/** The four numbers to watch. Small totals swing wildly, so counts come before percentages. */
export function GrowthFunnel({ events, cohorts }: { events: Event[]; cohorts?: GrowthCohorts }) {
  const n = (metric: string) => events.find(event => event.metric === metric)?.n ?? 0;
  const all = (prefix: string) => ['tiktok', 'instagram', 'other'].reduce((sum, source) => sum + n(prefix + '-' + source), 0);
  return <section className="mb-8 rounded-xl border border-border bg-card p-4">
    <h2 className="font-serif text-2xl">Growth funnel</h2>
    <p className="my-2 text-sm text-muted-foreground">Last 30 days. The first two rows count only visitors who accepted analytics, so treat them as a sample.</p>
    <table className="w-full text-left text-sm"><tbody>
      <tr><th className="py-1 font-normal">TikTok visits that finished a tool</th><td>{of(n('tool-any-tiktok'), n('visit-tiktok'))}</td></tr>
      {([['tarot', 'Tarot'], ['chart', 'Birth chart'], ['library', 'Spells and herbs']] as const).map(([tool, label]) =>
        <tr key={tool}><th className="py-1 font-normal">{label} use that became a signup</th><td>{of(all('signup-' + tool), all('tool-' + tool))}</td></tr>)}
      <tr><th className="py-1 font-normal">Signups with no tool use</th><td>{all('signup-none')}</td></tr>
      {cohorts && <>
        <tr><th className="py-1 font-normal">New members who posted or replied within 24 hours</th><td>{of(cohorts.firstContribution.n, cohorts.firstContribution.cohort)}</td></tr>
        <tr><th className="py-1 font-normal">New members active again on a later day within 7 days</th><td>{of(cohorts.weekReturn.n, cohorts.weekReturn.cohort)}</td></tr></>}
    </tbody></table>
    <p className="mt-2 text-xs text-muted-foreground">“Active again” means a post, reply, check-in, saved entry or tarot reading. Quiet reading isn’t counted.</p>
  </section>;
}
