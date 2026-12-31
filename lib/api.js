// Small helpers for the Phase 2 route handlers (app/api/**/route.js).
import { NextResponse } from 'next/server';
import { serialize } from './serialize.js';
import { bootstrap } from './server/bootstrap.js';
import { getUserFromRequest, isStaff, isStaffVerified, isInternal, isInternalVerified } from './auth.js';
import { getCollection } from './mongo.js';
import { resolveAccess } from './access.js';

export class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const json = (data, status = 200) => NextResponse.json(serialize(data), { status });

export { serialize };

export async function readJson(request) {
  try { return await request.json(); } catch { return {}; }
}

export const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// Wraps a handler: bootstrap, session lookup, HttpError -> JSON response, no stack traces to clients.
// handler({ request, params, user, url }) -> Response
export function route(handler) {
  return async (request, ctx) => {
    try {
      await bootstrap();
      const user = await getUserFromRequest(request);
      const params = ctx?.params ? await ctx.params : {};
      return await handler({ request, params, user, url: new URL(request.url) });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message, ...(e.extra || {}) }, { status: e.status });
      console.error('API error:', e);
      return NextResponse.json({ error: 'Internal error' }, { status: 500 });
    }
  };
}

export function requireUser(user) {
  if (!user) throw new HttpError(401, 'Not authenticated');
  return user;
}

// AUTH_PASSWORD_SPEC_1.md §4: a staff/admin session needs its second factor
// before it can reach anything under /admin — not just the staff role.
// totpRequired lets the client send an unenrolled staff member to set up
// TOTP instead of a bare "not authorized".
export function requireStaff(user) {
  requireUser(user);
  if (!isStaff(user)) throw new HttpError(403, 'Not authorized');
  if (!isStaffVerified(user)) throw new HttpError(403, 'Two-factor authentication required', { totpRequired: true });
  return user;
}

// Staff OR team (PMs, foremen, architects, field). Use only on routes with
// no revenue in them; anything with money stays on requireStaff.
export function requireInternal(user) {
  requireUser(user);
  if (!isInternal(user) || user.status === 'suspended') throw new HttpError(403, 'Not authorized');
  if (!isInternalVerified(user)) throw new HttpError(403, 'Two-factor authentication required', { totpRequired: true });
  return user;
}

// Loads a project and the viewer's access. Non-members get 404 for a project they can't see
// only when `hide` is set; otherwise 403 (matches Phase 1 behaviour).
export async function loadProject(user, projectId, { hide = false } = {}) {
  requireUser(user);
  const project = await (await getCollection('projects')).findOne({ id: String(projectId || '') });
  if (!project) throw new HttpError(404, 'Project not found');
  const access = await resolveAccess(user, project);
  if (!access) throw new HttpError(hide ? 404 : 403, hide ? 'Not found' : 'You do not have access to this project');
  return { project, access };
}
