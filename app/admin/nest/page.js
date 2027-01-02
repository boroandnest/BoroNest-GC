'use client';

// Nest's to-do (staff only). Nest drafts reminders and updates; staff send
// them as drafted, edit and send, snooze or dismiss. Each decision teaches
// Nest: how often to suggest a kind, the house style (edited drafts), and,
// for low-risk reminders only, whether it may send on its own.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import SiteNav from '@/components/site-nav';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import EmptyState from '@/components/brand/empty-state';

const AUDIENCE = { client: 'To the client', prospect: 'To the prospect', sub: 'To the sub', staff: 'For staff' };
const field = 'w-full rounded-md border-2 border-[var(--d-ivory)]/45 bg-[var(--d-forest)] px-3 py-2 text-sm text-[var(--d-ivory)]';

export default function NestPage() {
  const [data, setData] = useState(null);
  const [running, setRunning] = useState(false);

  async function load() {
    const r = await fetch('/api/admin/nest');
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(d.error || 'Could not load'); setData({ open: [], recent: [], learning: [] }); return; }
    setData(d);
  }
  useEffect(() => { load(); }, []);

  async function run() {
    setRunning(true);
    const r = await fetch('/api/admin/nest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const d = await r.json().catch(() => ({}));
    setRunning(false);
    if (!r.ok) { toast.error(d.error || 'Nest could not plan'); return; }
    toast.success(d.created ? `Nest found ${d.created} thing${d.created > 1 ? 's' : ''} to do` : 'Nothing new. Everything is covered.');
    load();
  }

  async function toggleAuto(kind, on) {
    const r = await fetch('/api/admin/nest/policy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, autoSend: on }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(d.error || 'Could not change'); return; }
    load();
  }

  return (
    <>
      <SiteNav />
      <div className="container py-8">
        <Link href="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> PM Console</Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl tracking-tight">Nest&apos;s to-do</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Reminders and updates Nest drafted from your projects and quotes. Nothing goes to a client or sub until you send it.</p>
          </div>
          <Button onClick={run} disabled={running}>{running ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />} Check now</Button>
        </div>

        {data?.emailWarning && (
          <p role="alert" className="mt-5 flex items-start gap-2 rounded-lg border-2 border-[var(--d-brick)]/70 bg-[var(--d-brick)]/10 p-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{data.emailWarning}</p>
        )}

        {!data ? <div className="flex min-h-[40vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div> : (
          <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr),minmax(0,1fr)]">
            <section aria-label="Suggestions">
              {data.open.length === 0
                ? <EmptyState type="inbox" title="Nothing waiting" description="Nest checks every weekday morning. Tap Check now to look again." actionLabel="Check now" onAction={run} />
                : <ul className="space-y-4">{data.open.map(a => <Suggestion key={a.id} a={a} onDone={load} />)}</ul>}

              {data.recent.length > 0 && (
                <>
                  <h2 className="mb-2 mt-10 text-sm font-semibold uppercase tracking-[0.18em] text-[var(--d-brick-lo)]">Recently handled</h2>
                  <ul className="divide-y divide-[var(--d-hair)] rounded-xl border border-[var(--d-hair)]">
                    {data.recent.map(a => (
                      <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                        <span className="min-w-0 truncate">{a.subject}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{a.decision === 'autoSent' ? 'Sent by Nest' : a.status}{a.note ? ` · ${a.note}` : ''} · {a.decidedBy}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <aside className="rounded-xl border-2 border-[var(--d-ivory)]/20 bg-[var(--d-forest-2)] p-5 lg:sticky lg:top-24">
              <h2 className="text-base font-semibold">What Nest is learning</h2>
              <p className="mt-1 text-xs text-muted-foreground">From your decisions. Dismissed kinds come up less often; edited drafts become Nest&apos;s house style.</p>
              <ul className="mt-4 space-y-3">
                {data.learning.map(k => (
                  <li key={k.kind} className="rounded-lg border border-[var(--d-hair)] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold">{k.label}</div>
                        <div className="text-xs text-muted-foreground">{AUDIENCE[k.audience]} · every {k.cadenceDays} day{k.cadenceDays === 1 ? '' : 's'} at most</div>
                      </div>
                      <span className="shrink-0 text-right text-xs"><span className="block text-base font-semibold tabular-nums">{k.approvalRate}%</span>approved</span>
                    </div>
                    <div className="mt-2 text-xs text-muted-foreground">{k.decisions} decisions · {k.edited} edited · {k.dismissed} dismissed{k.autoSent ? ` · ${k.autoSent} auto-sent` : ''}</div>
                    {['sub_coi_reminder', 'client_docs_reminder'].includes(k.kind) && (
                      <label className={`mt-2 flex items-center gap-2 text-xs ${k.autoSendReady || k.autoSend ? '' : 'opacity-60'}`}>
                        <input type="checkbox" checked={k.autoSend} disabled={!k.autoSendReady && !k.autoSend} onChange={e => toggleAuto(k.kind, e.target.checked)} className="h-4 w-4 accent-[var(--d-brick)]" />
                        Let Nest send these on its own{!k.autoSendReady && !k.autoSend ? ' (after 10 decisions, 90% approved)' : ''}
                      </label>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-4 flex items-start gap-1.5 text-xs text-[var(--d-mist)]"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />Nest never tells a client or sub about margins, costs, market rates or other companies, and never quotes a dollar figure that isn&apos;t theirs. Messages that break this are blocked, even after editing.</p>
            </aside>
          </div>
        )}
      </div>
    </>
  );
}

function Suggestion({ a, onDone }) {
  const [subject, setSubject] = useState(a.subject);
  const [body, setBody] = useState(a.body);
  const [busy, setBusy] = useState(false);
  const external = a.audience !== 'staff';
  const needsFill = /\[Add [^\]]*\]/.test(body);

  async function act(decision, extra = {}) {
    setBusy(true);
    const r = await fetch(`/api/admin/nest/${a.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, subject, body, ...extra }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { toast.error(d.error || 'Could not do that'); return; }
    toast.success(decision === 'send' ? (d.action.status === 'sent' ? (a.to ? 'Sent' : 'Marked done') : `Not delivered: ${d.action.note || 'email failed'}`) : decision === 'dismiss' ? 'Dismissed. Nest will learn from it.' : 'Snoozed');
    onDone();
  }

  return (
    <li className="rounded-xl border-2 border-[var(--d-ivory)]/25 bg-[var(--d-forest-2)] p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-[var(--d-brick)]/20 px-2 py-0.5 font-semibold text-[var(--d-brick-lo)]">{AUDIENCE[a.audience]}</span>
        <span className="font-semibold">{a.kindLabel}</span>
        <span className="text-muted-foreground">· {a.reason}</span>
        <span className="ml-auto text-muted-foreground" title="How often staff approve this kind">{Math.round((a.confidence || 0.5) * 100)}% likely useful</span>
      </div>
      {a.to && <div className="mt-2 text-xs text-muted-foreground">To {a.to}</div>}
      {a.problems?.length > 0 && <p role="alert" className="mt-2 text-xs text-[#F08A62]">Blocked until fixed: {a.problems.join(', ')}</p>}
      {external ? (
        <>
          <label className="mt-3 block text-xs text-muted-foreground">Subject<input value={subject} onChange={e => setSubject(e.target.value)} className={`mt-1 ${field}`} /></label>
          <label className="mt-2 block text-xs text-muted-foreground">Message<textarea rows={Math.min(14, body.split('\n').length + 2)} value={body} onChange={e => setBody(e.target.value)} className={`mt-1 ${field}`} /></label>
          {needsFill && <p className="mt-1 text-xs text-[var(--d-brick-lo)]">Fill in the [bracketed] part before sending.</p>}
        </>
      ) : (
        <p className="mt-3 text-sm text-[var(--d-mist)]">{body}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => act('send')} disabled={busy || (external && needsFill)}>{external ? 'Send' : 'Done'}</Button>
        <Button size="sm" variant="outline" onClick={() => act('snooze', { snoozeDays: 3 })} disabled={busy}>Snooze 3 days</Button>
        <Button size="sm" variant="outline" onClick={() => act('dismiss')} disabled={busy}>Not needed</Button>
      </div>
    </li>
  );
}
