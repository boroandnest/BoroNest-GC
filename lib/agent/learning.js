// How Nest gets better at its job from staff decisions.
//
// Every suggestion ends as approved (sent as drafted), edited (sent after a
// change), dismissed (wrong or unwanted) or snoozed. Per kind of suggestion
// we keep those counts, and from them:
//   - confidence: how likely staff are to approve this kind (Laplace-smoothed),
//     recorded with each suggestion so calibration can be checked later;
//   - cadence: kinds staff keep dismissing are suggested less often;
//   - examples: the last few drafts staff edited and sent, which the drafting
//     step uses as the house style for that kind;
//   - auto-send: only for low-risk reminders, only once staff switch it on,
//     and only after a track record (10+ decisions, 90%+ approved, under 20%
//     needing edits). Anything touching money or a client's scope is never
//     auto-sent.

export const AUTO_ELIGIBLE = ['sub_coi_reminder', 'client_docs_reminder'];
export const MIN_DECISIONS_FOR_AUTO = 10;

export function emptyStats(kind) {
  return { kind, approved: 0, edited: 0, dismissed: 0, snoozed: 0, autoSent: 0, examples: [], autoSend: false };
}

export function decisions(s) { return (s.approved || 0) + (s.edited || 0) + (s.dismissed || 0); }

export function approvalRate(s) {
  return ((s.approved || 0) + (s.edited || 0) + 1) / (decisions(s) + 2);
}

export function editShare(s) {
  const sent = (s.approved || 0) + (s.edited || 0);
  return sent ? (s.edited || 0) / sent : 0;
}

// 1x normally; 2x once most of at least 3 decisions were dismissals; 3x when
// nearly all were.
export function cadenceMultiplier(s) {
  const n = decisions(s);
  if (n < 3) return 1;
  const d = (s.dismissed || 0) / n;
  return d > 0.75 ? 3 : d > 0.5 ? 2 : 1;
}

export function autoSendReady(s) {
  return AUTO_ELIGIBLE.includes(s.kind) && decisions(s) >= MIN_DECISIONS_FOR_AUTO && approvalRate(s) >= 0.9 && editShare(s) < 0.2;
}

export function canAutoSend(s) { return !!s.autoSend && autoSendReady(s); }

// Fold one decision into the stats. Edited drafts become examples (newest
// first, at most 5).
export function recordDecision(s, { decision, editedBody }) {
  const next = { ...emptyStats(s.kind), ...s, examples: [...(s.examples || [])] };
  if (decision === 'approved') next.approved += 1;
  else if (decision === 'edited') {
    next.edited += 1;
    if (editedBody) next.examples = [String(editedBody).slice(0, 1500), ...next.examples].slice(0, 5);
  } else if (decision === 'dismissed') next.dismissed += 1;
  else if (decision === 'snoozed') next.snoozed += 1;
  else if (decision === 'autoSent') next.autoSent += 1;
  // A kind that starts getting dismissed loses auto-send until it earns it back.
  if (next.autoSend && !autoSendReady(next)) next.autoSend = false;
  return next;
}
