import { count } from './academy-metrics';
import { noteToolUse } from './profile-nudge';
import { visitSource } from './visit-source';
import type { FunnelMetric, FunnelTool } from './academy-metric-keys';

/** Consent-gated totals. No member, page address or reading is sent. Each step counts once a session. */
function once(metric: FunnelMetric) {
  const key = 'spellful:counted:' + metric;
  try { if (sessionStorage.getItem(key)) return; } catch { return; }
  if (!count(metric)) return;
  try { sessionStorage.setItem(key, '1'); } catch { /* Already sent. */ }
}
const lastTool = 'spellful:last-tool';

export function countVisit() { once(`visit-${visitSource()}`); }
export function countTool(tool: FunnelTool) {
  try { localStorage.setItem(lastTool, tool); } catch { /* Attribution only. */ }
  noteToolUse(tool);
  once(`tool-any-${visitSource()}`);
  once(`tool-${tool}-${visitSource()}`);
}
export function countSignup() {
  let tool: string | null = null;
  try { tool = localStorage.getItem(lastTool); } catch { /* Attribution only. */ }
  const known = tool === 'tarot' || tool === 'chart' || tool === 'library' ? tool : 'none';
  once(`signup-${known}-${visitSource()}`);
}
