// One customer = same email (case-insensitive) or same phone (digits only).
// Used to give the first rendering free and to cap floorplan uploads, since
// we pay to process every floorplan before the customer has signed.
export const FLOORPLAN_LIMIT = 2;

export function normEmail(v) {
  return typeof v === 'string' && v.includes('@') ? v.trim().toLowerCase() : null;
}
export function normPhone(v) {
  const d = typeof v === 'string' ? v.replace(/\D/g, '') : '';
  if (d.length === 11 && d.startsWith('1')) return d.slice(1);
  return d.length >= 10 ? d : null;
}

// Mongo filter for earlier quotes from the same customer, or null when we
// have nothing to match on.
export function sameCustomerFilter({ email, phone }) {
  const or = [];
  const e = normEmail(email); const p = normPhone(phone);
  if (e) or.push({ customerEmail: e });
  if (p) or.push({ customerPhone: p });
  return or.length ? { $or: or } : null;
}

// Given earlier quotes from this customer, how many floorplans they may
// still send and whether this rendering is their free first one.
export function customerAllowance(previous = []) {
  const usedPlans = previous.reduce((n, q) => n + (q.attachments || []).filter(a => a.purpose === 'floorplan').length, 0);
  const hadRendering = previous.some(q => q.rendering?.requested);
  return { floorplansLeft: Math.max(0, FLOORPLAN_LIMIT - usedPlans), freeRendering: !hadRendering };
}

// Default follow-up: next business day at 10am New York time is close
// enough; we store "createdAt + 1 day", skipping to Monday from Fri/Sat.
export function defaultFollowUp(createdAt = new Date()) {
  const d = new Date(createdAt.getTime() + 24 * 3600000);
  const day = d.getUTCDay();
  if (day === 6) d.setUTCDate(d.getUTCDate() + 2);
  if (day === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}
