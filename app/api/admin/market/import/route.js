import { v4 as uuid } from 'uuid';
import { getCollection } from '@/lib/mongo';
import { route, json, requireStaff, HttpError } from '@/lib/api';
import { readPriceRows } from '@/lib/market/xlsx';
import { parsePriceRows, summarize } from '@/lib/market/benchmarks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Staff: upload the market benchmark workbook (.xlsx). It is parsed on the
// server and stored in the database, never in the code repository (which
// is public), so competitor names and prices stay internal.
export const POST = route(async ({ request, user }) => {
  requireStaff(user);
  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') throw new HttpError(422, 'Choose the benchmark workbook (.xlsx)');
  if (file.size > 5 * 1024 * 1024) throw new HttpError(413, 'The workbook can be up to 5 MB');
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) throw new HttpError(422, 'That is not an .xlsx file');
  let parsed;
  try { parsed = await readPriceRows(buf); } catch { throw new HttpError(422, 'Could not read that workbook'); }
  const entries = parsePriceRows(parsed.rows);
  if (!entries.length) throw new HttpError(422, 'No price rows found. The workbook needs a sheet with "Project type" and "Firm" columns.');
  const checked = typeof form.get('checkedAt') === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(form.get('checkedAt')) ? form.get('checkedAt') : new Date().toISOString().slice(0, 10);
  const doc = {
    id: uuid(), fileName: String(file.name || 'benchmark.xlsx').slice(0, 200), sheet: parsed.sheet,
    checkedAt: checked, entries, summary: summarize(entries),
    importedAt: new Date(), importedBy: user.name || user.email
  };
  await (await getCollection('market_benchmarks')).insertOne(doc);
  return json({ id: doc.id, rows: entries.length, projectTypes: doc.summary.length }, 201);
});
