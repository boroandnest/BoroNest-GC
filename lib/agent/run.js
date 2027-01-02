// Runs Nest's planning loop against the database and handles staff
// decisions. Kept out of the pure planner so the rules stay testable.
//
//   plan()    gather state → planActions → polish drafts → guard → store
//             as suggestions (auto-send the few kinds that have earned it)
//   decide()  staff approve / edit / dismiss / snooze a suggestion; sends
//             it if approved, and folds the decision into the kind's stats
import { v4 as uuid } from 'uuid';
import { getCollection } from '../mongo.js';
import { HttpError } from '../api.js';
import { planActions, KINDS } from './planner.js';
import { guard, EXTERNAL } from './policy.js';
import { emptyStats, recordDecision, approvalRate, canAutoSend } from './learning.js';
import { polishDraft } from './draft.js';
import { sendNestMessage } from '../email.js';

async function loadStats() {
  const rows = await (await getCollection('agent_policy')).find({}, { projection: { _id: 0 } }).toArray();
  const stats = Object.fromEntries(Object.keys(KINDS).map(k => [k, emptyStats(k)]));
  for (const r of rows) stats[r.kind] = { ...emptyStats(r.kind), ...r };
  return stats;
}

// Names Nest must never put in front of a client or sub: every firm in the
// latest market benchmark.
async function forbiddenNames() {
  const latest = await (await getCollection('market_benchmarks')).find({}, { projection: { 'entries.firm': 1, checkedAt: 1 } }).sort({ importedAt: -1 }).limit(1).next();
  return { names: [...new Set((latest?.entries || []).map(e => e.firm))], benchmark: latest ? { checkedAt: latest.checkedAt } : null };
}

async function gatherState() {
  const projects = await (await getCollection('projects')).find({ status: { $nin: ['archived'] } }, { projection: { _id: 0 } }).limit(500).toArray();
  const ids = projects.map(p => p.id);
  const group = (rows, key = 'projectId') => rows.reduce((m, r) => ((m[r[key]] ||= []).push(r), m), {});
  const [docs, parties, cois, msgs, quotes] = await Promise.all([
    (await getCollection('documents')).find({ projectId: { $in: ids } }, { projection: { _id: 0, projectId: 1, docType: 1, category: 1, reviewStatus: 1 } }).toArray(),
    (await getCollection('project_parties')).find({ projectId: { $in: ids }, role: 'sub', status: 'accepted' }, { projection: { _id: 0 } }).toArray(),
    (await getCollection('cois')).find({ projectId: { $in: ids } }, { projection: { _id: 0, projectId: 1, holderId: 1, status: 1 } }).toArray(),
    (await getCollection('messages')).aggregate([
      { $match: { projectId: { $in: ids }, fromRole: { $in: ['bn_staff', 'bn_team'] }, $or: [{ audience: { $size: 0 } }, { audience: 'client' }, { audience: { $exists: false } }] } },
      { $group: { _id: '$projectId', last: { $max: '$createdAt' } } }
    ]).toArray(),
    (await getCollection('rate_quotes')).find({ status: { $in: ['captured', 'contacted', 'walkthrough', 'won'] } }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(300).toArray()
  ]);
  // Subs' user ids, to match their COIs.
  const users = await (await getCollection('users')).find({ email: { $in: parties.map(p => p.userEmail) } }, { projection: { _id: 0, id: 1, email: 1, name: 1 } }).toArray();
  const byEmail = Object.fromEntries(users.map(u => [u.email, u]));
  for (const s of parties) { s.userId = byEmail[s.userEmail]?.id || null; s.userName = byEmail[s.userEmail]?.name || null; }
  return {
    projects, documents: group(docs), parties: group(parties), cois: group(cois),
    lastClientUpdate: Object.fromEntries(msgs.map(m => [m._id, m.last])), quotes
  };
}

// Post what Nest sent to a client or sub into the project thread too, so it
// shows in their workspace and counts as an update.
async function logToThread(action, body) {
  if (!action.projectId || !['client', 'sub'].includes(action.audience)) return;
  await (await getCollection('messages')).insertOne({
    id: uuid(), projectId: action.projectId, authorId: null, fromName: 'Boro & Nest (via Nest)', fromRole: 'bn_staff',
    body, audience: [action.audience], createdAt: new Date(), viaNest: true
  });
}

async function deliver(action, { subject, body }) {
  if (!action.to) return { delivered: false, note: 'Internal task: nothing to send' };
  const res = await sendNestMessage({ to: action.to, subject, body });
  if (res.error || res.skipped) return { delivered: false, note: res.error || 'Email not configured' };
  await logToThread(action, body);
  return { delivered: true, emailId: res.id || null };
}

export async function plan({ now = Date.now(), trigger = 'manual' } = {}) {
  const actionsCol = await getCollection('agent_actions');
  const [state, stats, { names, benchmark }] = await Promise.all([gatherState(), loadStats(), forbiddenNames()]);
  const history = await actionsCol.find({ createdAt: { $gte: new Date(now - 90 * 86400000) } }, { projection: { _id: 0, key: 1, status: 1, createdAt: 1, decidedAt: 1, snoozedUntil: 1 } }).toArray();
  const suggestions = planActions({ now, ...state, benchmark, history, stats });

  const created = [];
  for (const s of suggestions) {
    const kindStats = stats[s.kind];
    let draft = { subject: s.subject, body: s.body };
    if (EXTERNAL.includes(s.audience) && !s.needsEdit) draft = await polishDraft({ ...s, examples: kindStats.examples }, { forbiddenNames: names });
    const problems = guard(`${draft.subject}\n${draft.body}`, { audience: s.audience, forbiddenNames: names, allowedAmounts: s.allowedAmounts });
    const doc = {
      id: uuid(), ...s, ...draft, kindLabel: KINDS[s.kind].label, problems,
      confidence: Math.round(approvalRate(kindStats) * 100) / 100,
      status: 'suggested', trigger, createdAt: new Date(now)
    };
    if (!problems.length && canAutoSend(kindStats)) {
      const sent = await deliver(doc, draft);
      if (sent.delivered) {
        Object.assign(doc, { status: 'sent', decision: 'autoSent', decidedAt: new Date(), decidedBy: 'Nest (auto)', ...sent });
        stats[s.kind] = recordDecision(kindStats, { decision: 'autoSent' });
        await (await getCollection('agent_policy')).updateOne({ kind: s.kind }, { $set: stats[s.kind] }, { upsert: true });
      }
    }
    await actionsCol.insertOne(doc);
    // Record the prediction so calibration (Brier score) can be checked.
    await (await getCollection('ai_predictions')).insertOne({
      id: uuid(), agent: 'nest', taskType: s.kind, projectId: s.projectId || null, confidence: String(doc.confidence),
      prediction: 'staff_approves', envelope: { actionId: doc.id }, outcome: doc.status === 'sent' ? true : null,
      resolvedAt: doc.status === 'sent' ? new Date() : null, resolvedBy: doc.status === 'sent' ? 'auto' : null, createdAt: new Date()
    });
    created.push(doc.id);
  }
  return { created: created.length };
}

export async function decide(id, { decision, subject, body, snoozeDays }, user) {
  const col = await getCollection('agent_actions');
  const a = await col.findOne({ id });
  if (!a) throw new HttpError(404, 'Suggestion not found');
  if (a.status !== 'suggested') throw new HttpError(409, 'This one was already handled');
  if (!['send', 'dismiss', 'snooze'].includes(decision)) throw new HttpError(422, 'Unknown decision');

  const by = user?.name || user?.email || 'staff';
  const stats = (await loadStats())[a.kind] || emptyStats(a.kind);
  let update; let learned;

  if (decision === 'send') {
    const final = { subject: String(subject ?? a.subject).slice(0, 200), body: String(body ?? a.body).slice(0, 8000) };
    const edited = final.body.trim() !== String(a.body).trim() || final.subject.trim() !== String(a.subject).trim();
    if (/\[Add [^\]]*\]/.test(final.body)) throw new HttpError(422, 'Fill in the [bracketed] part before sending');
    const { names } = await forbiddenNames();
    const problems = guard(`${final.subject}\n${final.body}`, { audience: a.audience, forbiddenNames: names, allowedAmounts: a.allowedAmounts || [] });
    if (problems.length) throw new HttpError(422, `Not sent: this message ${problems.join(', ')}`);
    const sent = await deliver(a, final);
    // A failed email stays on the to-do list (and teaches Nest nothing) so
    // staff can fix the cause and send again.
    if (a.to && !sent.delivered) throw new HttpError(502, `Not sent: ${sent.note}`);
    update = { status: 'sent', decision: edited ? 'edited' : 'approved', ...final, ...sent };
    learned = recordDecision(stats, { decision: edited ? 'edited' : 'approved', editedBody: edited ? final.body : null });
  } else if (decision === 'dismiss') {
    update = { status: 'dismissed', decision: 'dismissed' };
    learned = recordDecision(stats, { decision: 'dismissed' });
  } else {
    const days = Math.min(30, Math.max(1, Number(snoozeDays) || 3));
    update = { status: 'snoozed', decision: 'snoozed', snoozedUntil: new Date(Date.now() + days * 86400000) };
    learned = recordDecision(stats, { decision: 'snoozed' });
  }
  await col.updateOne({ id }, { $set: { ...update, decidedAt: new Date(), decidedBy: by } });
  await (await getCollection('agent_policy')).updateOne({ kind: a.kind }, { $set: learned }, { upsert: true });
  if (decision !== 'snooze') {
    await (await getCollection('ai_predictions')).updateOne(
      { agent: 'nest', 'envelope.actionId': id },
      { $set: { outcome: decision === 'send', resolvedAt: new Date(), resolvedBy: by } }
    );
  }
  return col.findOne({ id }, { projection: { _id: 0 } });
}

export async function setAutoSend(kind, on) {
  if (!KINDS[kind]) throw new HttpError(404, 'Unknown kind');
  const stats = (await loadStats())[kind];
  const next = { ...stats, autoSend: !!on };
  if (on && !canAutoSend(next)) throw new HttpError(422, 'Nest has not earned auto-send for this yet (needs 10+ decisions, 90% approved, few edits, and a low-risk kind)');
  await (await getCollection('agent_policy')).updateOne({ kind }, { $set: next }, { upsert: true });
  return next;
}

export { loadStats };
