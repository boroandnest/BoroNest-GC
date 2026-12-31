import { getCollection } from '@/lib/mongo';
import { route, json, readJson, loadProject, HttpError } from '@/lib/api';
import { logEvent } from '@/lib/access';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const REVIEW = ['received', 'approved', 'needs_changes'];

// PATCH { reviewStatus, reviewNote? } — B&N staff or team mark a document
// approved or needing changes (e.g. the building sent back the alteration
// agreement). Everyone on the project sees the status; only B&N sets it.
export const PATCH = route(async ({ request, user, params }) => {
  const { project, access } = await loadProject(user, params.id);
  if (access.role !== 'bn_staff' && access.role !== 'bn_team') throw new HttpError(403, 'Only Boro & Nest can review documents');
  const body = await readJson(request);
  if (!REVIEW.includes(body.reviewStatus)) throw new HttpError(422, 'reviewStatus must be received, approved or needs_changes');
  const docs = await getCollection('documents');
  const doc = await docs.findOne({ id: String(params.docId), projectId: project.id });
  if (!doc) throw new HttpError(404, 'Document not found');
  const set = {
    reviewStatus: body.reviewStatus,
    reviewNote: String(body.reviewNote || '').slice(0, 500) || null,
    reviewedBy: user.name || user.username || user.email,
    reviewedAt: new Date()
  };
  await docs.updateOne({ id: doc.id }, { $set: set });
  await logEvent(project.id, user, access.role, 'document_reviewed', { documentId: doc.id, reviewStatus: set.reviewStatus });
  const { _id, ...out } = { ...doc, ...set };
  return json({ document: out });
});
