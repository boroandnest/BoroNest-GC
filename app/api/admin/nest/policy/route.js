import { route, json, readJson, requireStaff } from '@/lib/api';
import { setAutoSend } from '@/lib/agent/run';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Staff: let Nest send one low-risk kind on its own (only once earned).
export const POST = route(async ({ request, user }) => {
  requireStaff(user);
  const b = await readJson(request);
  return json({ policy: await setAutoSend(String(b.kind || ''), !!b.autoSend) });
});
