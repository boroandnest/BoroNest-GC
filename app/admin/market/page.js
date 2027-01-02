'use client';

// Internal market rate card. Staff: medians, where B&N sits, and the firm
// rows behind each median (names, figures, scope, sources). Team: medians
// and where B&N sits only. Clients never see this page or its data.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import SiteNav from '@/components/site-nav';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { ArrowLeft, ChevronDown, ExternalLink, Loader2, Lock, Upload } from 'lucide-react';
import EmptyState from '@/components/brand/empty-state';

const fmt = (n, unit) => n == null ? '—' : unit === 'psf' ? `$${Math.round(n)}/sf` : `$${Math.round(n).toLocaleString()}`;
const TONE = { 'Below market': 'bg-[var(--d-sage)]/25 text-[var(--d-ivory)]', 'At market': 'bg-white/10 text-[var(--d-ivory)]', 'Above market': 'bg-[var(--d-brick)]/25 text-[var(--d-brick-lo)]' };

// Low–high market bar with the typical mark and B&N's price.
function RangeBar({ low, typical, high, bn }) {
  if (low == null || high == null) return null;
  const min = Math.min(low, bn ?? low) * 0.9; const max = Math.max(high, bn ?? high) * 1.05;
  const at = v => `${((v - min) / (max - min)) * 100}%`;
  return (
    <div className="relative mt-2 h-6" aria-hidden="true">
      <div className="absolute top-2.5 h-1.5 rounded-full bg-white/15" style={{ left: at(low), width: `calc(${at(high)} - ${at(low)})` }} />
      <div className="absolute top-1.5 h-3.5 w-0.5 bg-[var(--d-mist)]" style={{ left: at(typical) }} title="Typical" />
      {bn != null && <div className="absolute top-0.5 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-[var(--d-forest)] bg-[var(--d-brick)]" style={{ left: at(bn) }} title="Boro&Nest" />}
    </div>
  );
}

export default function MarketPage() {
  const [data, setData] = useState(undefined);
  const [scope, setScope] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const fileRef = useRef(null);

  async function load() {
    const r = await fetch('/api/admin/market');
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(d.error || 'Could not load'); setData(null); return; }
    setData(d.benchmark); setScope(d.scope);
  }
  useEffect(() => { load(); }, []);

  async function importFile(file) {
    if (!file) return;
    setBusy(true);
    const fd = new FormData(); fd.append('file', file);
    const r = await fetch('/api/admin/market/import', { method: 'POST', body: fd });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { toast.error(d.error || 'Import failed'); return; }
    toast.success(`Imported ${d.rows} prices across ${d.projectTypes} project types`);
    load();
  }

  const staff = scope === 'staff';
  const groups = data ? [['Residential', data.summary.filter(s => s.unit === 'project' || /Apartment|Brownstone|Kitchen|Bathroom/.test(s.projectType))], ['Commercial', data.summary.filter(s => !(s.unit === 'project' || /Apartment|Brownstone|Kitchen|Bathroom/.test(s.projectType)))]] : [];

  return (
    <>
      <SiteNav />
      <div className="container py-8">
        <Link href="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> PM Console</Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl tracking-tight">Market rates</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">What NYC contractors publish, by project type, against our published rate card.</p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs text-[var(--d-mist)]"><Lock className="h-3 w-3" /> Internal only. Clients see their own bids through Quote Check, never these numbers.</p>
          </div>
          {staff && (
            <div>
              <input ref={fileRef} type="file" accept=".xlsx" className="sr-only" onChange={e => { importFile(e.target.files?.[0]); e.target.value = ''; }} aria-label="Benchmark workbook" />
              <Button onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />} Import workbook</Button>
            </div>
          )}
        </div>

        {data === undefined ? <div className="flex min-h-[40vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>
          : !data ? <EmptyState className="mt-8" title="No market data yet" description={staff ? 'Import the market rate benchmark workbook (.xlsx). It stays in the database, not in the code.' : 'An admin imports the market benchmark. It shows here once they do.'} actionLabel={staff ? 'Import workbook' : null} onAction={staff ? () => fileRef.current?.click() : undefined} />
          : (
            <>
              <p className="mt-6 text-xs text-muted-foreground">Prices checked {data.checkedAt} · compared with rate card v{data.rateCardVersion ?? '—'}{staff && data.fileName ? ` · from ${data.fileName}, imported by ${data.importedBy}` : ''}. Medians of published guides; firms define scope differently, so match scope before quoting a gap.</p>
              {groups.map(([name, rows]) => rows.length > 0 && (
                <section key={name} className="mt-6">
                  <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-[var(--d-brick-lo)]">{name}</h2>
                  <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {rows.map(s => {
                      const firms = staff ? (data.entries || []).filter(e => e.projectType === s.projectType) : [];
                      const isOpen = open === s.projectType;
                      return (
                        <li key={s.projectType} className="rounded-xl border-2 border-[var(--d-ivory)]/20 bg-[var(--d-forest-2)] p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-semibold">{s.projectType}</div>
                              <div className="text-xs text-muted-foreground">{s.firms} firm{s.firms === 1 ? '' : 's'} · {s.evidence} evidence</div>
                            </div>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${TONE[s.where?.label] || 'bg-white/5 text-muted-foreground'}`}>{s.where?.label}</span>
                          </div>
                          <dl className="mt-3 grid grid-cols-4 gap-2 text-xs">
                            <div><dt className="text-muted-foreground">Low</dt><dd>{fmt(s.low, s.unit)}</dd></div>
                            <div><dt className="text-muted-foreground">Typical</dt><dd className="font-semibold">{fmt(s.typical, s.unit)}</dd></div>
                            <div><dt className="text-muted-foreground">High</dt><dd>{fmt(s.high, s.unit)}</dd></div>
                            <div><dt className="text-[var(--d-brick-lo)]">B&amp;N</dt><dd className="font-semibold">{s.bn ? fmt(s.bn.lo, s.bn.basis === 'project' ? 'project' : 'psf') : '—'}</dd></div>
                          </dl>
                          {s.where?.pct != null && <RangeBar low={s.low} typical={s.typical} high={s.high} bn={s.bn?.lo} />}
                          {s.where?.pct != null && <p className="mt-1 text-xs text-[var(--d-mist)]">{Math.abs(Math.round(s.where.pct * 100))}% {s.where.pct < 0 ? 'below' : 'above'} typical</p>}
                          {staff && firms.length > 0 && (
                            <>
                              <button onClick={() => setOpen(isOpen ? null : s.projectType)} aria-expanded={isOpen} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--d-mist)] hover:text-[var(--d-ivory)]">
                                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} /> {isOpen ? 'Hide' : 'Show'} firm prices
                              </button>
                              {isOpen && (
                                <ul className="mt-2 space-y-2 border-t border-[var(--d-hair)] pt-2">
                                  {firms.map(f => (
                                    <li key={f.firm} className="text-xs">
                                      <div className="flex justify-between gap-2"><span className="font-medium">{f.firm}</span><span className="tabular-nums">{fmt(f.low, f.unit)}–{fmt(f.high, f.unit)}{f.openTop ? '+' : ''}</span></div>
                                      <div className="text-muted-foreground">{f.scope}{f.source && <> · <a href={f.source} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 underline">source <ExternalLink className="h-3 w-3" /></a></>}</div>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </>
          )}
      </div>
    </>
  );
}
