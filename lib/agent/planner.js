// Nest's planner: looks at projects, quotes and documents and suggests the
// next message or task. Pure: it gets a snapshot of state and returns
// suggestions; lib/agent/run.js gathers the state and stores the results.
//
// Each suggestion: { kind, key, audience, to, subject, body, reason,
// projectId, quoteId, dueAt, allowedAmounts }. `key` dedupes: one open
// suggestion per kind per thing, and none again until the kind's cadence
// has passed since the last decision.
import { checklist } from '../documents/catalog.js';
import { cadenceMultiplier, emptyStats } from './learning.js';
import { PHASES } from '../projects/phases.js';

const DAY = 86400000;

export const KINDS = {
  client_docs_reminder: { label: 'Building documents the client owes', audience: 'client', cadenceDays: 4 },
  sub_coi_reminder: { label: 'Sub certificate of insurance', audience: 'sub', cadenceDays: 3 },
  client_weekly_update: { label: 'Weekly client update', audience: 'client', cadenceDays: 7 },
  quote_follow_up: { label: 'Quote follow-up', audience: 'prospect', cadenceDays: 2 },
  quote_check_open: { label: 'Quote Check still open', audience: 'staff', cadenceDays: 3 },
  benchmark_stale: { label: 'Market rates need a refresh', audience: 'staff', cadenceDays: 14 }
};

const first = name => String(name || '').trim().split(/\s+/)[0] || 'there';
const ts = d => (d ? new Date(d).getTime() : 0);

// May this kind be suggested again for this key? Not while one is open,
// and not within cadence × multiplier days of the last decision.
function allowed(kind, key, history, stats, now) {
  const mine = history.filter(h => h.key === key);
  if (mine.some(h => h.status === 'suggested')) return false;
  const last = Math.max(0, ...mine.map(h => ts(h.decidedAt || h.createdAt)));
  const snoozedUntil = Math.max(0, ...mine.map(h => ts(h.snoozedUntil)));
  if (snoozedUntil > now) return false;
  const wait = KINDS[kind].cadenceDays * cadenceMultiplier(stats[kind] || emptyStats(kind)) * DAY;
  return !last || now - last >= wait;
}

export function planActions({ now = Date.now(), projects = [], documents = {}, parties = {}, cois = {}, lastClientUpdate = {}, quotes = [], benchmark = null, history = [], stats = {} }) {
  const out = [];
  const add = a => { if (allowed(a.kind, a.key, history, stats, now)) out.push({ audience: KINDS[a.kind].audience, allowedAmounts: [], ...a }); };

  for (const p of projects) {
    if (p.status === 'archived' || p.status === 'on_hold') continue;
    const done = p.phase === 'Close-Out' && Number(p.percentComplete) >= 100;
    if (done) continue;

    // 1. Building documents the client provides (co-op / condo paperwork).
    const owed = checklist(p, documents[p.id] || []).filter(r => r.type?.from === 'client' && (r.status === 'missing' || r.status === 'needs_changes'));
    if (owed.length && p.clientEmail) {
      const lines = owed.map(r => `- ${r.type.label}${r.status === 'needs_changes' ? ' (needs changes: see the note on it)' : ''}`).join('\n');
      add({
        kind: 'client_docs_reminder', key: `client_docs_reminder:${p.id}`, projectId: p.id, to: p.clientEmail,
        subject: `Documents we still need for ${p.name}`,
        body: `Hi ${first(p.clientName)},\n\nTo keep ${p.name} on schedule we still need:\n${lines}\n\nYour managing agent usually sends these with the building's insurance requirements. You can upload them on the project's Documents tab, or reply to this email with them attached.\n\nThank you,\nBoro & Nest`,
        reason: `${owed.length} client document${owed.length > 1 ? 's' : ''} missing or needing changes`
      });
    }

    // 2. Subs on the job without a certificate of insurance on file.
    for (const s of parties[p.id] || []) {
      if (s.role !== 'sub' || s.status !== 'accepted') continue;
      const has = (cois[p.id] || []).some(c => c.holderId && c.holderId === s.userId && ['verified', 'pending'].includes(c.status));
      if (has) continue;
      add({
        kind: 'sub_coi_reminder', key: `sub_coi_reminder:${p.id}:${s.userEmail}`, projectId: p.id, to: s.userEmail,
        subject: `Certificate of insurance needed: ${p.name}`,
        body: `Hi ${first(s.userName)},\n\nWe don't have your certificate of insurance for ${p.name} yet. The building needs it before anyone from your crew can be scheduled there.\n\nPlease upload it in your Boro & Nest workspace under Insurance, naming the additional insureds listed on the project.\n\nThanks,\nBoro & Nest`,
        reason: 'Sub accepted on the project with no COI on file'
      });
    }

    // 3. A client who hasn't heard from us in a week.
    const lastUpdate = ts(lastClientUpdate[p.id]);
    if (p.clientEmail && now - Math.max(lastUpdate, ts(p.createdAt)) >= 7 * DAY) {
      const i = PHASES.indexOf(p.phase);
      const next = i >= 0 && i < PHASES.length - 1 ? PHASES[i + 1] : null;
      add({
        kind: 'client_weekly_update', key: `client_weekly_update:${p.id}`, projectId: p.id, to: p.clientEmail,
        subject: `${p.name}: this week`,
        body: `Hi ${first(p.clientName)},\n\nA quick update on ${p.name}: we're in ${p.phase || 'Discovery'}, about ${Math.round(Number(p.percentComplete) || 0)}% of the way through${next ? `, with ${next} up next` : ''}.\n\n[Add this week's highlights and anything you need from them.]\n\nYou can see progress, photos and documents any time in your Boro & Nest workspace.\n\nBoro & Nest`,
        reason: lastUpdate ? `No client update in ${Math.floor((now - lastUpdate) / DAY)} days` : 'No client update since the project started',
        needsEdit: true
      });
    }
  }

  for (const q of quotes) {
    // 4. Quote follow-ups that have come due.
    if (['captured', 'contacted', 'walkthrough'].includes(q.status) && q.followUpAt && ts(q.followUpAt) <= now && q.contactEmail) {
      const own = [q.result?.totalLo, q.result?.totalHi].map(Number).filter(Number.isFinite);
      add({
        kind: 'quote_follow_up', key: `quote_follow_up:${q.id}`, quoteId: q.id, to: q.contactEmail, allowedAmounts: own,
        subject: `Your Boro & Nest quote ${q.publicRef || ''}`.trim(),
        body: `Hi ${first(q.contactName)},\n\nFollowing up on the quote you saved${q.callRequested ? ' and your request for a call' : ''}. Would a quick call or an on-site visit this week help? The visit is where we confirm conditions and lock in your price.\n\nReply with a time that works, or book here: https://boroandnestnyc.com/book-call\n\nBoro & Nest`,
        reason: q.callRequested ? 'Asked for a custom call' : 'Follow-up date has come'
      });
    }
    // 5. Quote Checks still open after 3 days.
    const qc = q.quoteCheck;
    if (qc && qc.status === 'open' && ts(qc.updatedAt) && now - ts(qc.updatedAt) >= 3 * DAY) {
      add({
        kind: 'quote_check_open', key: `quote_check_open:${q.id}`, quoteId: q.id, to: null,
        subject: `Quote Check open: ${q.contactName}`,
        body: `${q.contactName}'s Quote Check has ${qc.openItems?.length || 0} item(s) still to match: ${(qc.openItems || []).join('; ')}. Match the scope or ask the homeowner for the missing detail.`,
        reason: 'Open for 3+ days'
      });
    }
  }

  // 6. Market benchmark older than 90 days.
  if (benchmark && now - ts(benchmark.checkedAt) >= 90 * DAY) {
    add({
      kind: 'benchmark_stale', key: 'benchmark_stale', to: null,
      subject: 'Market rates are over 90 days old',
      body: `The market benchmark was checked on ${benchmark.checkedAt}. Refresh the workbook and import it on Market rates so sales calls use current numbers.`,
      reason: 'Checked 90+ days ago'
    });
  }
  return out;
}
