import { route, json, readJson, requireStaff } from '@/lib/api';
import { decide } from '@/lib/agent/run';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Staff: send (as drafted or edited), dismiss or snooze one suggestion.
export const POST = route(async ({ request, params, user }) => {
  requireStaff(user);
  const b = await readJson(request);
  return json({ action: await decide(params.id, { decision: b.decision, subject: b.subject, body: b.body, snoozeDays: b.snoozeDays }, user) });
});
