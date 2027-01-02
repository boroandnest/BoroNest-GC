import { getCollection } from '@/lib/mongo';
import { route, json, readJson, requireStaff } from '@/lib/api';
import { plan, loadStats } from '@/lib/agent/run';
import { KINDS } from '@/lib/agent/planner';
import { approvalRate, autoSendReady, cadenceMultiplier, decisions } from '@/lib/agent/learning';
import { usingResendTestSender } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// Staff: Nest's suggestions and what it has learned per kind.
export const GET = route(async ({ user }) => {
  requireStaff(user);
  const col = await getCollection('agent_actions');
  const [open, recent, stats] = await Promise.all([
    col.find({ status: 'suggested' }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(100).toArray(),
    col.find({ status: { $ne: 'suggested' } }, { projection: { _id: 0 } }).sort({ decidedAt: -1 }).limit(40).toArray(),
    loadStats()
  ]);
  const learning = Object.entries(KINDS).map(([kind, k]) => {
    const s = stats[kind];
    return { kind, label: k.label, audience: k.audience, cadenceDays: k.cadenceDays * cadenceMultiplier(s), decisions: decisions(s),
      approvalRate: Math.round(approvalRate(s) * 100), approved: s.approved, edited: s.edited, dismissed: s.dismissed, autoSent: s.autoSent,
      autoSend: !!s.autoSend, autoSendReady: autoSendReady(s), examples: (s.examples || []).length };
  });
  return json({ open, recent, learning, emailWarning: usingResendTestSender() ? 'Email goes out from Resend\'s test sender (onboarding@resend.dev), which only delivers to the Resend account owner. Verify boroandnestnyc.com in Resend and set RESEND_FROM_EMAIL.' : null });
});

// Staff: run the planner now.
export const POST = route(async ({ request, user }) => {
  requireStaff(user);
  await readJson(request).catch(() => ({}));
  return json(await plan({ trigger: `manual:${user.email}` }));
});
