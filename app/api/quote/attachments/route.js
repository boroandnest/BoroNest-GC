import { getCollection } from '@/lib/mongo';
import { route, json, HttpError } from '@/lib/api';
import { rateLimit } from '@/lib/auth';
import { serverDerivedIp } from '@/lib/request-ip';
import { saveUploadedFile, checkUpload, humanSize } from '@/lib/uploads';
import { ATTACHMENT_PURPOSES } from '@/lib/quote/layouts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BYTES = 25 * 1024 * 1024;

// PUBLIC. The price guide uploads a floorplan, a quote the prospect is
// holding, or a room photo for a rendering, before they've saved the quote.
// The file is stored unclaimed; /api/quote/capture claims it (by its id) when
// the quote is saved. Only staff can download it (/api/files/:id allows a
// file with no project only for staff), so the uploader gets back an id, not
// a link.
export const POST = route(async ({ request }) => {
  if (!rateLimit(`quote-attach:${serverDerivedIp(request)}`, 15, 3600000)) {
    throw new HttpError(429, 'Too many uploads. Email your files to admin@boroandnestnyc.com instead.');
  }
  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') throw new HttpError(422, 'Choose a file to upload');
  if (file.size > MAX_BYTES) throw new HttpError(413, 'Files can be up to 25 MB');
  const purpose = Object.hasOwn(ATTACHMENT_PURPOSES, form.get('purpose')) ? form.get('purpose') : 'floorplan';
  // Floorplans cost us to process, and each customer gets 2. The real limit
  // is enforced per customer when the quote is saved; this per-connection
  // cap just stops someone uploading dozens before they ever save.
  if (purpose === 'floorplan' && !rateLimit(`quote-plan:${serverDerivedIp(request)}`, 4, 24 * 3600000)) {
    throw new HttpError(429, 'Each customer can send up to 2 floorplans. Email admin@boroandnestnyc.com if you need us to see more.');
  }
  const typeError = await checkUpload(file, { imagesOnly: purpose === 'room_photo' });
  if (typeError) throw new HttpError(422, typeError);

  const saved = await saveUploadedFile(file, 'quote-attachments', { photo: purpose === 'room_photo' });
  await (await getCollection('files')).insertOne({
    ...saved, kind: 'quote_attachment', purpose, quoteId: null, projectId: null, ownerUserId: null, uploadedAt: new Date()
  });
  return json({ id: saved.id, name: saved.filename, size: humanSize(saved.size), purpose }, 201);
});
