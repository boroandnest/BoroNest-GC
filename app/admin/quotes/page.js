'use client';

// Quote requests from the price guide (staff only). Each request shows the
// range the prospect saw as a B&N receipt, the layout they picked, the
// floorplans / competing quotes they uploaded, and any rendering request,
// which staff move from requested → in progress → sent.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import SiteNav from '@/components/site-nav';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { ArrowLeft, CalendarClock, Download, Image as ImageIcon, Loader2, Mail, Phone } from 'lucide-react';
import Receipt from '@/components/brand/receipt';
import EmptyState from '@/components/brand/empty-state';
import { LayoutPlan } from '@/components/brand/floorplan-picker';
import { ATTACHMENT_PURPOSES, BUILDING_ERAS, layoutOf } from '@/lib/quote/layouts';
import { formatMoney } from '@/lib/format';
import { QUOTE_DISCLAIMER } from '@/lib/quote/disclaimer';

const STATUS_LABELS = { captured: 'New', contacted: 'Contacted', walkthrough: 'Walkthrough booked', won: 'Won', lost: 'Lost' };
const RENDER_LABELS = { requested: 'Requested', in_progress: 'In progress', sent: 'Sent' };
const FILTERS = [['due', 'Follow up due'], ['all', 'All quotes'], ['rendering', 'Rendering requested'], ['files', 'Has files']];
const OPEN = ['captured', 'contacted', 'walkthrough'];

// "Overdue" / "Today" / "Jan 4" for a quote's follow-up date.
function followUpState(q) {
  if (!q.followUpAt || !OPEN.includes(q.status)) return null;
  const d = new Date(q.followUpAt); const now = new Date();
  const sod = new Date(now); sod.setHours(0, 0, 0, 0);
  const eod = new Date(now); eod.setHours(23, 59, 59, 999);
  if (d < sod) return { label: 'Follow up overdue', tone: 'brick' };
  if (d <= eod) return { label: 'Follow up today', tone: 'brick' };
  return { label: `Follow up ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`, tone: null };
}
const toDateInput = d => (d ? new Date(new Date(d).getTime() - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '');

const range = r => !r ? '' : r.noPublishedBand ? 'Case by case' : r.openEnded ? `From ${formatMoney(r.totalLo, { cents: false })}` : `${formatMoney(r.totalLo, { cents: false })}–${formatMoney(r.totalHi, { cents: false })}`;
const titleCase = k => (k || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const when = d => new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function QuoteRequestsPage() {
  const [quotes, setQuotes] = useState(null);
  const [filter, setFilter] = useState('due');
  const [selectedId, setSelectedId] = useState(null);

  async function load(f = filter) {
    const qs = f === 'rendering' ? '?rendering=1' : f === 'files' ? '?files=1' : f === 'due' ? '?due=1' : '';
    const r = await fetch(`/api/admin/quotes${qs}`);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(d.error || 'Could not load quote requests'); setQuotes([]); return; }
    setQuotes(d.quotes);
    setSelectedId(id => (d.quotes.some(q => q.id === id) ? id : d.quotes[0]?.id || null));
  }
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const q = useMemo(() => quotes?.find(x => x.id === selectedId) || null, [quotes, selectedId]);

  async function patch(body) {
    const r = await fetch(`/api/admin/quotes/${q.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(d.error || 'Could not update'); return; }
    setQuotes(list => list.map(x => (x.id === d.quote.id ? d.quote : x)));
    toast.success('Updated');
  }

  return (
    <>
      <SiteNav />
      <div className="container py-8">
        <Link href="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> PM Console</Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl tracking-tight">Quote requests</h1>
            <p className="mt-1 text-sm text-muted-foreground">Saved from the price guide, with floorplans, quotes to compare and rendering requests.</p>
          </div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter quote requests">
            {FILTERS.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={filter === k} onClick={() => { setFilter(k); load(k); }}
                className={`rounded-full border-2 px-3 py-1.5 text-xs font-semibold ${filter === k ? 'border-[var(--d-brick)] bg-[var(--d-brick)] text-white' : 'border-[var(--d-ivory)]/40 text-[var(--d-mist)] hover:border-[var(--d-ivory)]/80'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {!quotes ? (
          <div className="flex min-h-[40vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--d-brick-lo)]" /></div>
        ) : quotes.length === 0 ? (
          filter === 'due'
          ? <EmptyState type="inbox" className="mt-8" title="No follow-ups due" description="Every open quote has been followed up. New quotes come due the next business day." actionLabel="See all quotes" onAction={() => { setFilter('all'); load('all'); }} />
          : <EmptyState type="quotes" className="mt-8" actionHref="/quote" />
        ) : (
          <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr),minmax(0,1.4fr)]">
            <ul className="space-y-2" aria-label="Quote requests">
              {quotes.map(x => (
                <li key={x.id}>
                  <button onClick={() => setSelectedId(x.id)} aria-current={x.id === selectedId}
                    className={`w-full rounded-xl border-2 p-4 text-left transition-colors ${x.id === selectedId ? 'border-[var(--d-brick)] bg-[var(--d-brick)]/10' : 'border-[var(--d-ivory)]/25 bg-[var(--d-forest-2)] hover:border-[var(--d-ivory)]/60'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{x.contactName}</div>
                        <div className="truncate text-xs text-muted-foreground">{titleCase(x.conceptKey)} · {range(x.result)}</div>
                      </div>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{when(x.createdAt)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Tag>{STATUS_LABELS[x.status] || x.status}</Tag>
                      {x.rendering?.requested && <Tag tone="brick">Rendering · {RENDER_LABELS[x.rendering.status] || 'Requested'}</Tag>}
                      {x.attachments?.length > 0 && <Tag>{x.attachments.length} file{x.attachments.length > 1 ? 's' : ''}</Tag>}
                      {x.callRequested && <Tag tone="brick">Call requested</Tag>}
                      {x.property && <Tag tone="brick">Buying</Tag>}
                      {x.layoutKey && <Tag>{layoutOf(x.layoutKey)?.label}</Tag>}
                      {followUpState(x) && <Tag tone={followUpState(x).tone}>{followUpState(x).label}</Tag>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>

            {q && <Detail q={q} onPatch={patch} />}
          </div>
        )}
      </div>
    </>
  );
}

function Tag({ children, tone }) {
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${tone === 'brick' ? 'bg-[var(--d-brick)]/20 text-[var(--d-brick-lo)]' : 'bg-white/10 text-[var(--d-mist)]'}`}>{children}</span>;
}

// Private Quote Check: the homeowner's own bids vs ours. Contractor names
// stay here; the homeowner's link shows "Other bid A / B".
function QuoteCheckEditor({ q }) {
  const init = q.quoteCheck || {};
  const [bnTotal, setBnTotal] = useState(init.bnTotal ?? (q.result?.totalLo ? Math.round(Number(q.result.totalLo)) : ''));
  const [label, setLabel] = useState(init.projectLabel || (q.conceptKey?.includes('bath') ? 'bathroom' : q.conceptKey?.includes('kitchen') ? 'kitchen' : 'project'));
  const [bids, setBids] = useState(init.bids?.length ? init.bids.map(b => ({ ...b })) : [{ total: '', internalName: '' }]);
  const [items, setItems] = useState((init.openItems || ['Tile and fixture allowances', 'Building fees and filings', 'Hidden plumbing repairs']).join('\n'));
  const [matched, setMatched] = useState(init.status === 'matched');
  const [token, setToken] = useState(init.shareToken || null);
  const [busy, setBusy] = useState(false);
  const field = 'rounded-md border-2 border-[var(--d-ivory)]/45 bg-[var(--d-forest)] px-2 py-1.5 text-sm text-[var(--d-ivory)]';
  const openItems = items.split('\n').map(x => x.trim()).filter(Boolean);
  const link = token && typeof window !== 'undefined' ? `${window.location.origin}/quote-check/${token}` : null;

  async function save(extra = {}) {
    setBusy(true);
    const r = await fetch(`/api/admin/quotes/${q.id}/quote-check`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectLabel: label, bnTotal, bids, openItems: matched ? [] : openItems, status: matched ? 'matched' : 'open', ...extra })
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { toast.error(d.error || 'Could not save'); return; }
    setToken(d.quote.quoteCheck?.shareToken || null);
    toast.success(extra.share ? 'Saved. Private link ready.' : 'Saved');
  }

  return (
    <section className="rounded-xl border-2 border-[var(--d-ivory)]/25 bg-[var(--d-forest-2)] p-5">
      <h3 className="text-sm font-semibold">Quote Check (private bid comparison)</h3>
      <p className="mt-1 text-xs text-muted-foreground">The homeowner sees our total, their bids as "Other bid A, B…", and what still needs matching. Contractor names stay here.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-muted-foreground">Title: "Your ___ bids"<input value={label} onChange={e => setLabel(e.target.value)} maxLength={60} className={`mt-1 block w-full ${field}`} /></label>
        <label className="text-xs text-muted-foreground">Boro&amp;Nest total ($)<input inputMode="numeric" value={bnTotal} onChange={e => setBnTotal(e.target.value)} className={`mt-1 block w-full ${field}`} /></label>
      </div>
      <div className="mt-3 space-y-2">
        {bids.map((b, i) => (
          <div key={i} className="grid grid-cols-[80px,minmax(0,1fr),auto] items-center gap-2 sm:grid-cols-[80px,minmax(0,1fr),minmax(0,1fr),auto]">
            <span className="text-xs text-muted-foreground">Other bid {'ABCDEF'[i]}</span>
            <input aria-label={`Bid ${'ABCDEF'[i]} total`} placeholder="Total $" inputMode="numeric" value={b.total ?? ''} onChange={e => setBids(l => l.map((x, j) => (j === i ? { ...x, total: e.target.value } : x)))} className={field} />
            <input aria-label={`Bid ${'ABCDEF'[i]} contractor (internal)`} placeholder="Contractor (internal only)" value={b.internalName ?? ''} onChange={e => setBids(l => l.map((x, j) => (j === i ? { ...x, internalName: e.target.value } : x)))} className={`${field} order-last col-span-2 col-start-2 sm:order-none sm:col-span-1 sm:col-start-auto`} />
            <button type="button" onClick={() => setBids(l => l.filter((_, j) => j !== i))} aria-label={`Remove bid ${'ABCDEF'[i]}`} className="px-2 text-muted-foreground hover:text-[var(--d-ivory)]">×</button>
          </div>
        ))}
        {bids.length < 6 && <button type="button" onClick={() => setBids(l => [...l, { total: '', internalName: '' }])} className="text-xs font-semibold text-[var(--d-mist)] underline">Add a bid</button>}
      </div>
      <label className="mt-3 block text-xs text-muted-foreground">What still needs matching (one per line)
        <textarea rows={3} value={items} onChange={e => setItems(e.target.value)} disabled={matched} className={`mt-1 block w-full ${field} disabled:opacity-50`} />
      </label>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={matched} onChange={e => setMatched(e.target.checked)} className="h-4 w-4 accent-[var(--d-brick)]" />
        Scope is matched: show the homeowner the dollar gap
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => save()} disabled={busy}>Save</Button>
        <Button size="sm" variant="outline" onClick={() => save({ share: true })} disabled={busy}>{token ? 'Save & keep link' : 'Save & create private link'}</Button>
        {token && <Button size="sm" variant="outline" onClick={() => save({ revoke: true })} disabled={busy}>Turn off link</Button>}
      </div>
      {link && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <a href={link} target="_blank" rel="noreferrer" className="truncate underline">{link}</a>
          <button type="button" onClick={() => { navigator.clipboard?.writeText(link); toast.success('Link copied'); }} className="rounded border border-[var(--d-hair)] px-2 py-0.5">Copy</button>
        </div>
      )}
    </section>
  );
}

function FollowUp({ q, onPatch }) {
  const [method, setMethod] = useState('call');
  const [note, setNote] = useState('');
  const state = followUpState(q);
  const field = 'rounded-md border-2 border-[var(--d-ivory)]/45 bg-[var(--d-forest)] px-2 py-1.5 text-sm text-[var(--d-ivory)]';
  return (
    <section className={`rounded-xl border-2 p-5 ${state?.tone ? 'border-[var(--d-brick)]/70 bg-[var(--d-brick)]/10' : 'border-[var(--d-ivory)]/25 bg-[var(--d-forest-2)]'}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold"><CalendarClock className="h-4 w-4" /> Follow-up{state ? ` · ${state.label.replace('Follow up ', '')}` : ''}</h3>
        <label className="text-xs text-muted-foreground">Next follow-up
          <input type="date" value={toDateInput(q.followUpAt)} onChange={e => onPatch({ followUpAt: e.target.value ? `${e.target.value}T14:00:00Z` : null })} className={`mt-1 block ${field}`} />
        </label>
      </div>
      <form className="mt-3 grid grid-cols-[110px,minmax(0,1fr)] gap-2" onSubmit={async e => { e.preventDefault(); await onPatch({ logFollowUp: { method, note } }); setNote(''); }}>
        <select value={method} onChange={e => setMethod(e.target.value)} aria-label="How you followed up" className={field}>
          <option value="call">Call</option><option value="email">Email</option><option value="text">Text</option><option value="meeting">Meeting</option>
        </select>
        <input value={note} onChange={e => setNote(e.target.value)} maxLength={1000} placeholder="What happened? e.g. left voicemail" aria-label="Follow-up note" className={field} />
        <Button type="submit" size="sm" className="col-span-2 justify-self-start">Log follow-up</Button>
      </form>
      {(q.followUps || []).length > 0 && (
        <ol className="mt-3 space-y-1.5 text-sm">
          {[...q.followUps].reverse().map((f, i) => (
            <li key={i} className="text-[var(--d-mist)]"><span className="text-muted-foreground">{when(f.at)} · {f.by} · {f.method}</span>{f.note ? ` — ${f.note}` : ''}</li>
          ))}
        </ol>
      )}
    </section>
  );
}

function PropertyPanel({ p }) {
  const l = p.listing;
  const money = n => (n ? formatMoney(n, { cents: false }) : null);
  return (
    <section className="rounded-xl border-2 border-[var(--d-ivory)]/25 bg-[var(--d-forest-2)] p-5">
      <h3 className="text-sm font-semibold">Property they are thinking of buying{p.usePhotos ? '' : ' (asked us not to use the photos)'}</h3>
      {!l ? (
        <p className="mt-2 text-sm text-[var(--d-mist)]">No listing found for “{p.typedAddress}”. Ask the client for the listing link or floorplan.</p>
      ) : (
        <>
          <div className="mt-2 text-sm">{l.address}</div>
          <div className="text-xs text-muted-foreground">{[money(l.price), l.beds != null && `${l.beds} bd`, l.baths != null && `${l.baths} ba`, l.sqft && `${Number(l.sqft).toLocaleString()} sf`, l.homeType, l.status].filter(Boolean).join(' · ')}</div>
          {l.url && <a href={l.url} target="_blank" rel="noreferrer noopener" className="mt-1 inline-block text-xs underline">Open the listing</a>}
          {l.photos?.length > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {l.photos.map(src => (
                <a key={src} href={src} target="_blank" rel="noreferrer noopener" className="block aspect-[4/3] overflow-hidden rounded-md border border-[var(--d-hair)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                </a>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Detail({ q, onPatch }) {
  const layout = layoutOf(q.layoutKey);
  const items = [
    { id: 'pkg', name: titleCase(q.conceptKey) || 'Project', description: [q.serviceTierKey, q.sqft ? `${Number(q.sqft).toLocaleString()} sf` : null, q.borough === 'manhattan' ? 'Manhattan' : q.borough === 'outer' ? 'Outer borough' : null].filter(Boolean).join(' · '), display: range(q.result) },
    ...(q.callRequested ? [{ id: 'call-req', name: 'Custom call requested', display: 'Call them' }] : []),
    ...(q.property ? [{ id: 'property', name: 'Property they are buying', description: q.property.listing?.address || q.property.typedAddress, display: q.property.listing?.photos?.length ? `${q.property.listing.photos.length} photos` : 'Not found' }] : []),
    ...(layout ? [{ id: 'layout', name: `Layout: ${layout.label}`, description: layout.sqft, display: 'Noted' }] : []),
    ...(q.buildingEra ? [{ id: 'era', name: `Building: ${BUILDING_ERAS[q.buildingEra]}`, display: 'Noted' }] : []),
    ...(q.attachments || []).map(a => ({ id: a.id, name: ATTACHMENT_PURPOSES[a.purpose] || 'File', description: a.filename, display: a.purpose === 'competing_quote' ? 'Compare' : 'Received' })),
    ...(q.rendering?.requested ? [
      { id: 'render', name: 'Rendering of the finished space', description: `${q.rendering.free ? 'First request' : 'Repeat request'} · ${RENDER_LABELS[q.rendering.status] || 'Requested'}`, display: q.rendering.free ? 'Free' : 'Quoted separately' },
      ...(q.rendering.consultation ? [{ id: 'call', name: 'Phone consultation', display: 'Free' }] : [])
    ] : [])
  ];
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr),380px]">
      <div className="space-y-5">
        <section className="rounded-xl border-2 border-[var(--d-ivory)]/25 bg-[var(--d-forest-2)] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{q.contactName}</h2>
              {q.callRequested && <p className="mt-1 inline-block rounded-full bg-[var(--d-brick)] px-2.5 py-0.5 text-xs font-semibold text-white">Asked for a custom call</p>}
              {q.company && <div className="text-sm text-muted-foreground">{q.company}</div>}
              <div className="mt-2 flex flex-wrap gap-3 text-sm">
                {q.contactEmail && <a href={`mailto:${q.contactEmail}?subject=Your Boro%26Nest estimate ${q.publicRef}`} className="inline-flex items-center gap-1 underline"><Mail className="h-3.5 w-3.5" />{q.contactEmail}</a>}
                {q.contactPhone && <a href={`tel:${q.contactPhone}`} className="inline-flex items-center gap-1 underline"><Phone className="h-3.5 w-3.5" />{q.contactPhone}</a>}
              </div>
            </div>
            <label className="text-xs text-muted-foreground">Status
              <select value={q.status} onChange={e => onPatch({ status: e.target.value })} className="mt-1 block rounded-md border-2 border-[var(--d-ivory)]/45 bg-[var(--d-forest)] px-2 py-1.5 text-sm text-[var(--d-ivory)]">
                {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-3 text-xs text-muted-foreground">Ref {q.publicRef} · {when(q.createdAt)} · CTA {q.cta?.replace(/_/g, ' ')}{q.targetOpen ? ` · target ${q.targetOpen}` : ''}</div>
        </section>

        <FollowUp q={q} onPatch={onPatch} />

        <QuoteCheckEditor q={q} />

        {q.property && <PropertyPanel p={q.property} />}

        {layout && (
          <section className="rounded-xl border-2 border-[var(--d-ivory)]/25 bg-[var(--d-forest-2)] p-5">
            <h3 className="text-sm font-semibold">Layout they picked: {layout.label}</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-[200px,1fr]">
              <div className="self-start rounded-md bg-[var(--d-paper)] p-2 text-[#12322C]"><LayoutPlan plan={layout.plan} className="h-auto w-full" /></div>
              <p className="text-sm text-[var(--d-mist)]">{layout.sqft} · {layout.rooms}<br />{layout.note}</p>
            </div>
          </section>
        )}

        <section className="rounded-xl border-2 border-[var(--d-ivory)]/25 bg-[var(--d-forest-2)] p-5">
          <h3 className="text-sm font-semibold">Files</h3>
          {(q.attachments || []).length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No files uploaded.</p> : (
            <ul className="mt-3 space-y-2">
              {q.attachments.map(a => (
                <li key={a.id} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--d-hair)] px-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{a.filename}</div>
                    <div className="text-xs text-muted-foreground">{ATTACHMENT_PURPOSES[a.purpose]}</div>
                  </div>
                  <Button asChild size="sm" variant="outline"><a href={`/api/files/${a.id}`} target="_blank" rel="noreferrer"><Download className="mr-1 h-3.5 w-3.5" /> Open</a></Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {q.rendering?.requested && (
          <section className="rounded-xl border-2 border-[var(--d-brick)]/60 bg-[var(--d-brick)]/10 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="inline-flex items-center gap-2 text-sm font-semibold"><ImageIcon className="h-4 w-4" /> Rendering requested · {q.rendering.free ? 'free first request + phone consultation' : 'repeat request, quote it separately'}</h3>
              <select value={q.rendering.status || 'requested'} onChange={e => onPatch({ renderingStatus: e.target.value })} aria-label="Rendering status"
                className="rounded-md border-2 border-[var(--d-ivory)]/45 bg-[var(--d-forest)] px-2 py-1.5 text-sm text-[var(--d-ivory)]">
                {Object.entries(RENDER_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--d-mist)]">{q.rendering.notes || 'No style notes given.'}</p>
          </section>
        )}
      </div>

      <Receipt reference={q.publicRef} refLabel="QUOTE" kicker="their quote" metaRight={new Date(q.createdAt).toLocaleDateString('en-US')} items={items}
        total={{ label: q.result?.priceBasis === 'project' ? 'Quoted price' : 'Quoted range', display: range(q.result) }}
        disclaimer={QUOTE_DISCLAIMER}
        footer="The quote this customer saw on the price guide." />
    </div>
  );
}
