import { route, json, requireStaff } from '@/lib/api';
import { createNextVersion } from '@/lib/quote/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST — copy this card into a new draft version (the live card stays frozen).
export const POST = route(async ({ user, params }) => {
  requireStaff(user);
  return json({ card: await createNextVersion(params.id, user) });
});
