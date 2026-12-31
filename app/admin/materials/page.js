'use client';

// Materials & pricing — live supplier prices (Home Depot via Apify) and
// itemized quotes priced two ways (cost-plus and fixed).
//
// Who sees what (enforced by the APIs, mirrored here):
//   admins + Team Leads — run new pulls, build/save/print quotes
//   every team member   — view past pulls (supplier costs only, no client pricing)
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SiteNav from '@/components/site-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Loader2, Search, Plus, Trash2, Printer, Save, ExternalLink, ChevronDown, ChevronRight } from 'lucide-react';
import { priceQuote, DEFAULTS } from '@/lib/materials/quote';
import EmptyState from '@/components/brand/empty-state';

const money = (n) => (Number(n) || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const when = (d) => new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const emptyQuote = () => ({ id: null, title: '', clientName: '', method: 'fixed', settings: { ...DEFAULTS, taxPct: 8.875 }, lines: [] });

export default function MaterialsPage() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [pulls, setPulls] = useState(null);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState({});
  const [search, setSearch] = useState({ query: '', storeId: '', maxItems: 24 });
  const [pulling, setPulling] = useState(false);
  const [quote, setQuote] = useState(emptyQuote());
  const [quotes, setQuotes] = useState([]);
  const [saving, setSaving] = useState(false);

  const canPull = !!me?.canPullMaterials;
  const priced = useMemo(() => priceQuote(quote.lines, quote.settings), [quote.lines, quote.settings]);

  async function loadPulls(q = filter) {
    const r = await fetch(`/api/materials/pulls?limit=50${q ? `&q=${encodeURIComponent(q)}` : ''}`);
    if (r.status === 401) { router.replace('/login?next=/admin/materials'); return; }
    if (r.ok) setPulls((await r.json()).pulls);
  }
  async function loadQuotes() {
    const r = await fetch('/api/materials/quotes');
    if (r.ok) setQuotes((await r.json()).quotes);
  }
  useEffect(() => {
    fetch('/api/auth/me').then(r => r.ok ? r.json() : null).then(d => {
      if (!d?.user) { router.replace('/login?next=/admin/materials'); return; }
      setMe(d.user);
      if (d.user.canPullMaterials) loadQuotes();
    });
    loadPulls('');
  }, []);

  async function runPull(e) {
    e.preventDefault();
    setPulling(true);
    const r = await fetch('/api/materials/pull', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(search) });
    const d = await r.json().catch(() => ({}));
    setPulling(false);
    if (!r.ok) { toast.error(d.error || 'Pull failed'); return; }
    toast.success(`${d.pull.items.length} prices pulled for “${d.pull.query}”`);
    setOpen(o => ({ ...o, [d.pull.id]: true }));
    loadPulls();
  }

  function addItem(item, pull) {
    setQuote(q => ({ ...q, lines: [...q.lines, { kind: 'material', description: [item.brand, item.title].filter(Boolean).join(' · '), qty: 1, unit: item.unit || 'each', unitCost: item.price, sku: item.sku, url: item.url, pullId: pull.id }] }));
    toast.success('Added to quote');
  }
  const setLine = (i, patch) => setQuote(q => ({ ...q, lines: q.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  const setSetting = (k, v) => setQuote(q => ({ ...q, settings: { ...q.settings, [k]: v } }));

  async function saveQuote() {
    setSaving(true);
    const r = await fetch('/api/materials/quotes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(quote) });
    const d = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) { toast.error(d.error || 'Could not save'); return; }
    setQuote(q => ({ ...q, id: d.quote.id }));
    toast.success('Quote saved');
    loadQuotes();
  }

  const shown = quote.method === 'fixed' ? priced.fixed : priced.costPlus;

  return (
    <>
      <div className="print:hidden"><SiteNav /></div>
      <div className="container max-w-6xl py-8">
        <div className="print:hidden">
          <Link href="/admin" className="text-sm text-muted-foreground hover:underline">← PM Console</Link>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Materials &amp; pricing</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Live Home Depot prices to price a job from real supply costs.
            {canPull ? ' Pull prices, add them to a quote with labor, and compare cost-plus with a fixed price, line by line.' : ' Only admins and Team Leads can run new pulls. You can view every past pull below.'}
          </p>
        </div>

        {canPull && (
          <Card className="mt-6 print:hidden">
            <CardHeader>
              <CardTitle className="text-base">Pull live prices</CardTitle>
              <CardDescription>Each pull runs the Home Depot scraper once (uses Apify credits) and is saved for the whole team. Pulls take 20–90 seconds.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={runPull} className="grid gap-3 md:grid-cols-[1fr_120px_110px_auto] md:items-end">
                <div><Label htmlFor="q">What are you pricing?</Label><Input id="q" className="mt-1.5" value={search.query} onChange={e => setSearch(s => ({ ...s, query: e.target.value }))} placeholder="36 inch bathroom vanity" required /></div>
                <div><Label htmlFor="store">Store # (optional)</Label><Input id="store" className="mt-1.5" inputMode="numeric" maxLength={5} placeholder="Online" value={search.storeId} onChange={e => setSearch(s => ({ ...s, storeId: e.target.value.replace(/\D/g, '') }))} /></div>
                <div><Label htmlFor="max">Results</Label><Input id="max" className="mt-1.5" type="number" min={1} max={50} value={search.maxItems} onChange={e => setSearch(s => ({ ...s, maxItems: e.target.value }))} /></div>
                <Button type="submit" disabled={pulling}>{pulling ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Pulling…</> : <><Search className="mr-2 h-4 w-4" /> Pull prices</>}</Button>
              </form>
            </CardContent>
          </Card>
        )}

        <div className={`mt-6 grid gap-6 ${canPull ? 'lg:grid-cols-[1fr_1.15fr]' : ''} [&>*]:min-w-0`}>
          <Card className="print:hidden">
            <CardHeader>
              <CardTitle className="text-base">Price history</CardTitle>
              <CardDescription>Every pull by admins and Team Leads, newest first.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={e => { e.preventDefault(); loadPulls(filter); }} className="mb-3 flex gap-2">
                <Input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Search past pulls (e.g. toilet, tile)" />
                <Button type="submit" variant="outline">Search</Button>
              </form>
              {!pulls ? <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin" /></div>
                : pulls.length === 0 ? <EmptyState type={filter ? 'search' : 'generic'} compact title={filter ? 'No pulls match' : 'No price pulls yet'} description={filter ? 'Try a different product name.' : canPull ? 'Search a product above to pull live supplier prices.' : 'An admin or Team Lead pulls live prices; they show here once pulled.'} actionLabel={null} />
                : <div className="divide-y divide-border">
                  {pulls.map(p => (
                    <div key={p.id} className="py-2">
                      <button type="button" onClick={() => setOpen(o => ({ ...o, [p.id]: !o[p.id] }))} className="flex w-full items-start gap-2 text-left">
                        {open[p.id] ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" />}
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">“{p.query}” · {p.items.length} items</span>
                          <span className="block text-xs text-muted-foreground">{p.pulledBy?.username || p.pulledBy?.name} · {when(p.pulledAt)}{p.storeId ? ` · Store #${p.storeId}` : p.zip ? ` · ZIP ${p.zip}` : ''}</span>
                        </span>
                      </button>
                      {open[p.id] && (
                        <ul className="mt-2 space-y-1.5 pl-6">
                          {p.items.map(it => (
                            <li key={it.itemId} className="flex items-start gap-2 text-sm">
                              <span className="min-w-0 flex-1 break-words">
                                {it.brand && <span className="text-muted-foreground">{it.brand} · </span>}{it.title}
                                {it.url && <a href={it.url} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex align-middle text-muted-foreground hover:text-foreground" aria-label="Open on Home Depot"><ExternalLink className="h-3.5 w-3.5" /></a>}
                              </span>
                              <span className="shrink-0 font-mono">{money(it.price)}</span>
                              {canPull && <Button size="sm" variant="outline" className="h-7 shrink-0 px-2" onClick={() => addItem(it, p)}><Plus className="h-3.5 w-3.5" /></Button>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>}
            </CardContent>
          </Card>

          {canPull && (
            <Card className="print:border-0 print:shadow-none">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">Quote builder</CardTitle>
                  <div className="flex gap-2 print:hidden">
                    <Button size="sm" variant="outline" onClick={() => setQuote(emptyQuote())}>New</Button>
                    <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="mr-1.5 h-4 w-4" /> Print</Button>
                    <Button size="sm" disabled={saving} onClick={saveQuote}>{saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />} Save</Button>
                  </div>
                </div>
                <CardDescription className="print:hidden">Add items from the price history, add labor, then pick how to present the price.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><Label htmlFor="qt">Quote title</Label><Input id="qt" className="mt-1.5" value={quote.title} onChange={e => setQuote(q => ({ ...q, title: e.target.value }))} placeholder="Riverdale co-op 3H: hall bath" /></div>
                  <div><Label htmlFor="qc">Client</Label><Input id="qc" className="mt-1.5" value={quote.clientName} onChange={e => setQuote(q => ({ ...q, clientName: e.target.value }))} placeholder="Client name" /></div>
                </div>

                <div className="flex flex-wrap items-center gap-2 print:hidden" role="radiogroup" aria-label="Pricing method">
                  {[['fixed', 'Fixed price'], ['cost_plus', 'Cost-plus']].map(([k, label]) => (
                    <button key={k} type="button" role="radio" aria-checked={quote.method === k} onClick={() => setQuote(q => ({ ...q, method: k }))}
                      className={`rounded-full border-2 px-3 py-1 text-sm ${quote.method === k ? 'border-[var(--d-brick)] bg-[var(--d-brick)] text-white' : 'border-[hsl(40_38%_94%/0.7)]'}`}>{label}</button>
                  ))}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[500px] table-fixed text-sm">
                    <thead><tr className="text-left text-xs text-muted-foreground">
                      <th className="pb-2">Item</th><th className="pb-2 w-14">Qty</th><th className="pb-2 w-14">Unit</th><th className="pb-2 w-20">Unit cost</th>
                      <th className="pb-2 w-24 pl-1 text-right">{quote.method === 'fixed' ? 'Price' : 'Cost'}</th><th className="w-8 print:hidden" />
                    </tr></thead>
                    <tbody>
                      {quote.lines.length === 0 && <tr><td colSpan={6} className="py-3 text-muted-foreground">No lines yet. Add items from the price history, or a labor line below.</td></tr>}
                      {quote.lines.map((l, i) => (
                        <tr key={i} className="align-top">
                          <td className="py-1 pr-1.5"><Input className="h-8 px-2" aria-label="Item" value={l.description} onChange={e => setLine(i, { description: e.target.value })} />{l.kind === 'labor' && <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Labor</span>}</td>
                          <td className="py-1 pr-1.5"><Input className="h-8 px-2" aria-label="Quantity" type="number" min={0} step="any" value={l.qty} onChange={e => setLine(i, { qty: e.target.value })} /></td>
                          <td className="py-1 pr-1.5"><Input className="h-8 px-2" aria-label="Unit" value={l.unit} onChange={e => setLine(i, { unit: e.target.value })} /></td>
                          <td className="py-1 pr-1.5"><Input className="h-8 px-2" aria-label="Unit cost" type="number" min={0} step="0.01" value={l.unitCost} onChange={e => setLine(i, { unitCost: e.target.value })} /></td>
                          <td className="py-2 pl-1 text-right font-mono text-xs">{money(shown.lines[i]?.price)}</td>
                          <td className="py-1 print:hidden"><Button size="sm" variant="ghost" className="h-8 px-2" aria-label="Remove line" onClick={() => setQuote(q => ({ ...q, lines: q.lines.filter((_, j) => j !== i) }))}><Trash2 className="h-4 w-4" /></Button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap gap-2 print:hidden">
                  <Button size="sm" variant="outline" onClick={() => setQuote(q => ({ ...q, lines: [...q.lines, { kind: 'labor', description: 'Labor', qty: 8, unit: 'hr', unitCost: 75 }] }))}><Plus className="mr-1 h-4 w-4" /> Labor line</Button>
                  <Button size="sm" variant="outline" onClick={() => setQuote(q => ({ ...q, lines: [...q.lines, { kind: 'material', description: '', qty: 1, unit: 'each', unitCost: 0 }] }))}><Plus className="mr-1 h-4 w-4" /> Material line</Button>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 print:hidden">
                  {[['taxPct', 'Sales tax %'], ['feePct', 'Cost-plus fee %'], ['pmPct', 'PM %'], ['contingencyPct', 'Contingency %'], ['marginPct', 'Margin %']].map(([k, label]) => (
                    <div key={k}><Label htmlFor={k} className="text-xs">{label}</Label><Input id={k} className="mt-1" type="number" step="0.001" min={0} max={99} value={quote.settings[k]} onChange={e => setSetting(k, e.target.value)} /></div>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className={`rounded-lg border-2 p-3 ${quote.method === 'cost_plus' ? 'border-[var(--d-brick)]' : 'border-border'}`}>
                    <div className="text-xs uppercase tracking-widest text-muted-foreground">Cost-plus</div>
                    <div className="mt-1 text-2xl font-bold">{money(priced.costPlus.total)}</div>
                    <div className="mt-1 text-xs text-muted-foreground">Materials {money(priced.materials)} + labor {money(priced.labor)} + {priced.settings.feePct}% fee {money(priced.costPlus.fee)}</div>
                  </div>
                  <div className={`rounded-lg border-2 p-3 ${quote.method === 'fixed' ? 'border-[var(--d-brick)]' : 'border-border'}`}>
                    <div className="text-xs uppercase tracking-widest text-muted-foreground">Fixed price</div>
                    <div className="mt-1 text-2xl font-bold">{money(priced.fixed.total)}</div>
                    <div className="mt-1 text-xs text-muted-foreground print:hidden">Cost {money(priced.direct)} + PM {money(priced.fixed.pm)} + contingency {money(priced.fixed.contingency)} + margin {money(priced.fixed.margin)}</div>
                  </div>
                </div>
                {quote.method === 'cost_plus' && <p className="text-xs text-muted-foreground">Cost-plus: you pay actual cost for each line, plus a {priced.settings.feePct}% management fee ({money(priced.costPlus.fee)}). Receipts are shared.</p>}
                {quote.method === 'fixed' && <p className="text-xs text-muted-foreground">Fixed price: one all-in number. Line prices include management, contingency and overhead.</p>}
              </CardContent>
            </Card>
          )}
        </div>

        {canPull && quotes.length > 0 && (
          <Card className="mt-6 print:hidden">
            <CardHeader><CardTitle className="text-base">Saved quotes</CardTitle></CardHeader>
            <CardContent className="divide-y divide-border">
              {quotes.map(q => (
                <div key={q.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1"><span className="font-medium">{q.title}</span>{q.clientName ? ` · ${q.clientName}` : ''}<span className="block text-xs text-muted-foreground">{q.updatedBy?.name} · {when(q.updatedAt)}</span></span>
                  <span className="font-mono text-xs">Fixed {money(q.totals?.fixed)} · Cost-plus {money(q.totals?.costPlus)}</span>
                  <Button size="sm" variant="outline" onClick={() => setQuote({ id: q.id, title: q.title, clientName: q.clientName || '', method: q.method === 'fixed' ? 'fixed' : 'cost_plus', settings: q.settings, lines: q.lines })}>Open</Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
