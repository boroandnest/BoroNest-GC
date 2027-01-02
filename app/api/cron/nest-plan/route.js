import { route, json } from '@/lib/api';
import { requireCron } from '@/lib/cron';
import { plan } from '@/lib/agent/run';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// Every weekday morning: Nest plans the day's reminders and updates. Safe to
// repeat: it never opens a second suggestion for the same thing.
export const POST = route(async ({ request }) => {
  requireCron(request);
  return json({ ok: true, ...(await plan({ trigger: 'cron' })) });
});
