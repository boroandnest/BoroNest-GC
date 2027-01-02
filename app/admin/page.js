'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SiteNav from '@/components/site-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Loader2, Plus, ArrowRight, FolderPlus, UserPlus, Calculator, Building2, Receipt as ReceiptIcon, Tags } from 'lucide-react';
import CreateMenu from '@/components/brand/create-menu';
import { ProjectProgress } from '@/components/brand/staged-progress';
import { ROLE_LABELS } from '@/lib/api-helpers';
import { formatMoney } from '@/lib/format';
import Pill from '@/components/brand/pill';
import { Figure, SectionLabel } from '@/components/brand/stat';
import { BentoGrid, BentoTile } from '@/components/brand/bento';
import { AreaTrend } from '@/components/brand/chart';
import { MonthlyObligations } from '@/components/brand/heatmap';
import { VerticalMenu, EmptyState, AvatarStack } from '@/components/brand/menu';

const BOROUGHS = ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'];

// Everything a staff user can reach. One list so a new area is added once.
const AREAS = [
  { href: '/admin/templates', label: 'Scope templates' },
  { href: '/admin/insurance', label: 'Insurance queue', countKey: 'coisPending' },
  { href: '/admin/buildings', label: 'Buildings', countKey: 'buildings' },
  { href: '/admin/quote', label: 'Rate card' },
  { href: '/admin/settings', label: 'Site settings' },
  { href: '/admin/team', label: 'Team access' },
  { href: '/admin/materials', label: 'Materials & pricing' },
  { href: '/admin/quotes', label: 'Quote requests' },
  { href: '/admin/nest', label: "Nest's to-do" },
  { href: '/admin/market', label: 'Market rates (internal)' }
];

// The "Create new" menu (staff only).
const CREATE_ITEMS = [
  { label: 'Project', icon: FolderPlus, onClick: () => { const el = document.getElementById('create-project'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.querySelector('input')?.focus({ preventScroll: true }); } },
  { label: 'Team member', icon: UserPlus, href: '/admin/team' },
  { label: 'Materials quote', icon: Calculator, href: '/admin/materials' },
  { label: 'Building', icon: Building2, href: '/admin/buildings' },
  { label: 'Rate card', icon: Tags, href: '/admin/quote' },
  { label: 'Quote requests', icon: ReceiptIcon, href: '/admin/quotes' }
];

// The console renders figures; it never computes them. Every number below
// arrives from /api/admin/console as a string the server already rounded.
// Console areas a team member may open (mirrors app/admin/layout.js TEAM_PATHS).
const TEAM_AREAS = ['/admin/insurance', '/admin/buildings', '/admin/materials', '/admin/market'];

export default function AdminPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [projects, setProjects] = useState([]);
  const [pending, setPending] = useState([]);
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [team, setTeam] = useState(false);
  const [form, setForm] = useState({ type: 'Commercial', gmpCeiling: '', contingency: '' });

  async function load() {
    const me = await fetch('/api/auth/me');
    if (!me.ok) { router.replace('/login?next=/admin'); return; }
    const { user } = await me.json();
    if (!user.isStaff && !user.isTeam) { router.replace('/dashboard'); return; }
    // Team members (PM, foreman, architect, field) get the console without
    // revenue: the console API strips it server-side, and the admin-only
    // queues (account approvals, leads) are not even requested.
    const isTeamView = !user.isStaff;
    setTeam(isTeamView);
    const [kRes, pRes, uRes, cRes] = await Promise.all([
      fetch('/api/admin/console'),
      fetch('/api/projects'),
      isTeamView ? Promise.resolve(null) : fetch('/api/admin/users?status=pending'),
      isTeamView ? Promise.resolve(null) : fetch('/api/admin/scoping-calls')
    ]);
    if (kRes.ok) setData(await kRes.json());
    if (pRes.ok) setProjects((await pRes.json()).projects);
    if (uRes?.ok) setPending((await uRes.json()).users);
    if (cRes?.ok) setCalls((await cRes.json()).calls);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function createProject(e) {
    e.preventDefault();
    setCreating(true);
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form)
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) { toast.success(`Project ${d.project.code} created`); setForm({ type: 'Commercial', gmpCeiling: '', contingency: '' }); load(); }
    else toast.error(d.error || 'Failed');
    setCreating(false);
  }

  async function setStatus(id, status) {
    const res = await fetch(`/api/admin/users/${id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (res.ok) { toast.success(status === 'verified' ? 'Approved' : 'Updated'); load(); }
    else toast.error('Could not update');
  }

  if (loading) return <><SiteNav /><div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div></>;

  const t = data?.totals;
  const byId = new Map((data?.projects || []).map(p => [p.id, p]));

  return (
    <>
      <SiteNav />
      <div className="container py-8">
        <div className="mb-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <SectionLabel className="text-forest">{team ? 'Team' : 'Internal'}</SectionLabel>
              <h1 className="mt-2 text-3xl tracking-tight">PM Console</h1>
            </div>
            {!team && <CreateMenu items={CREATE_ITEMS} />}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Everything across every project. {data
              ? (data.problemCount || data.warnCount)
                ? <>{data.problemCount} needing action, {data.warnCount} to watch.</>
                : <>Nothing needs action right now.</>
              : null}
          </p>
          <VerticalMenu
            orientation="horizontal"
            className="mt-3"
            items={AREAS.filter(a => !team || TEAM_AREAS.includes(a.href)).map(a => ({
              ...a,
              count: a.countKey && data?.totals ? data.totals[a.countKey] || null : null,
              tone: a.countKey === 'coisPending' ? 'warn' : 'neutral'
            }))}
          />
        </div>

        {data && <Attention items={data.attention} />}

        {t && team && (
          <BentoGrid className="mt-8">
            <BentoTile tone="forest" span={2} label="Active projects" value={t.activeProjects} />
            <BentoTile label="Buildings" value={t.buildings} />
            <BentoTile label="Open violations" value={t.openViolations}
              badge={t.awaitingClosure ? `${t.awaitingClosure} awaiting` : null}
              foot={t.awaitingClosure ? 'fixed, not yet closed by HPD' : null} />
            <BentoTile tone={t.coisExpired ? 'alert' : t.coisExpiring ? 'sand' : 'plain'}
              label="Certificates expiring" value={t.coisExpiring}
              foot={t.coisExpired ? `${t.coisExpired} not compliant` : null} />
            <BentoTile label="Certificates to verify" value={t.coisPending || 0} />
          </BentoGrid>
        )}

        {t && !team && (
          // Bento: span and tone carry weight, not a hue per tile. The two
          // money tiles are the screen's subject, so they are the filled ones.
          <BentoGrid className="mt-8">
            <BentoTile tone="forest" span={2} label="GMP under management"
              value={formatMoney(t.gmpUnderManagement, { cents: false })}
              foot={`across ${t.activeProjects} project${t.activeProjects === 1 ? '' : 's'}`} />
            <BentoTile tone="sand" label="Contingency remaining"
              value={formatMoney(t.contingencyRemaining, { cents: false })} />
            <BentoTile label="Buildings" value={t.buildings} />
            <BentoTile label="Open violations" value={t.openViolations}
              badge={t.awaitingClosure ? `${t.awaitingClosure} awaiting` : null}
              foot={t.awaitingClosure ? 'fixed, not yet closed by HPD' : null} />
            <BentoTile tone={t.coisExpired ? 'alert' : t.coisExpiring ? 'sand' : 'plain'}
              label="Certificates expiring" value={t.coisExpiring}
              foot={t.coisExpired ? `${t.coisExpired} not compliant` : null} />
            <BentoTile tone={t.milestonesFailed || t.milestonesDisputed ? 'alert' : 'plain'}
              label="Milestones awaiting" value={t.milestonesAwaiting}
              foot={t.milestonesFailed || t.milestonesDisputed ? `${t.milestonesFailed} failed · ${t.milestonesDisputed} disputed` : null} />
            <BentoTile label="Accounts to approve" value={t.pendingUsers}
              foot={t.scopingCalls ? `${t.scopingCalls} scoping calls on file` : null} />
          </BentoGrid>
        )}

        <div className="mt-8 grid gap-6 lg:grid-cols-5 [&>*]:min-w-0">
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle className="text-base">Open violations</CardTitle>
              <CardDescription>
                Counted from the HPD issue date, so entering a backlog late cannot invent a drop.
                No AEP line is drawn: the threshold is per building, not per portfolio.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AreaTrend
                data={data?.trend || []}
                series={[
                  { key: 'open', label: 'Open', tone: 'forest' },
                  { key: 'awaiting', label: 'Awaiting HPD closure', tone: 'sand' }
                ]}
                empty="No violations on file yet."
              />
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Dated obligations</CardTitle>
              <CardDescription>{team ? 'Certificates and correct-by dates. Tap a day.' : 'Certificates, correct-by dates, releases and retainer periods. Tap a day.'}</CardDescription>
            </CardHeader>
            <CardContent>
              {data?.calendar && <MonthlyObligations month={data.calendar.month} days={data.calendar.days} />}
            </CardContent>
          </Card>
        </div>

        <Card className="mt-8">
          <CardHeader><CardTitle className="text-base">Projects</CardTitle><CardDescription>{team ? 'Every active project. Open one for scope, schedule, documents and photos.' : 'Ceiling and contingency as the server computes them.'}</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="pb-2"><SectionLabel>Code</SectionLabel></th>
                  <th className="pb-2"><SectionLabel>Project</SectionLabel></th>
                  <th className="pb-2"><SectionLabel>Progress</SectionLabel></th>
                  {!team && <th className="pb-2 text-right"><SectionLabel>Ceiling</SectionLabel></th>}
                  {!team && <th className="pb-2 text-right"><SectionLabel>Contingency</SectionLabel></th>}
                  <th />
                </tr>
              </thead>
              <tbody>
                {projects.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">No projects yet.</td></tr>}
                {projects.map(p => {
                  const f = byId.get(p.id);
                  return (
                    <tr key={p.id} className="border-b border-border/40 last:border-0">
                      <td className="py-3 data-mono text-xs text-muted-foreground">{p.code || (p.publicDemo ? 'DEMO' : '—')}</td>
                      <td className="py-3">
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs text-muted-foreground">{p.clientEmail || 'No client invited'}</div>
                      </td>
                      <td className="min-w-[220px] py-3 pr-4"><ProjectProgress project={p} size="sm" showLabels={false} /></td>
                      {!team && <td className="py-3 text-right data-mono">{f ? formatMoney(f.adjustedCeiling, { cents: false }) : '—'}</td>}
                      {!team && <td className="py-3 text-right">
                        {!f ? '—' : !f.contingencyConfigured ? (
                          // No reserve on file is unknown, not exhausted. Painting
                          // 0.00% in --alert here would be the same false alarm the
                          // attention list deliberately suppresses.
                          <Pill tone="neutral">Not set</Pill>
                        ) : (
                          <span className="inline-flex items-center gap-2">
                            <span className="data-mono">{formatMoney(f.contingencyRemaining, { cents: false })}</span>
                            <Pill tone={f.band === 'alert' ? 'problem' : f.band === 'sand' ? 'warn' : 'ok'}>{f.pctRemaining}%</Pill>
                          </span>
                        )}
                      </td>}
                      <td className="py-3 text-right whitespace-nowrap">
                        {!team && <Button asChild size="sm" variant="ghost"><Link href={`/admin/projects/${p.id}/estimate`}>Estimate</Link></Button>}
                        {!team && <Button asChild size="sm" variant="ghost"><Link href={`/admin/projects/${p.id}/milestones`}>Milestones</Link></Button>}
                        <Button asChild size="sm" variant="ghost"><Link href={`/projects/${p.id}`}>Open <ArrowRight className="ml-1 h-3 w-3" /></Link></Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {!team && <div className="mt-8 grid gap-6 md:grid-cols-2 [&>*]:min-w-0">
          <Card>
            <CardHeader><CardTitle className="text-base">Pending verification</CardTitle><CardDescription>Expediters and subcontractors wait here until approved.</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              {pending.length === 0 && (
                <EmptyState
                  media={<AvatarStack people={(data?.recentParties || []).length ? data.recentParties : [{ name: 'B' }, { name: 'N' }]} />}
                  title="Nobody waiting"
                  description="Expediters and subcontractors appear here when they apply, and cannot sign in until approved."
                />
              )}
              {pending.map(u => (
                <div key={u.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{u.company || u.name || u.email}</div>
                      <div className="break-words text-xs text-muted-foreground">{ROLE_LABELS[u.role] || u.role} · {u.email} · {u.phone}</div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {u.profile?.trades && <>Trades: {u.profile.trades} · </>}
                        {(u.profile?.license || u.profile?.licenses) && <>License: {u.profile.license || u.profile.licenses}</>}
                      </div>
                      <div className="mt-1 flex gap-3 text-xs">
                        {u.profile?.glCert && <a className="text-[var(--d-brick-lo)] hover:underline" href={u.profile.glCert} target="_blank" rel="noopener noreferrer">GL cert</a>}
                        {u.profile?.wcCert && <a className="text-[var(--d-brick-lo)] hover:underline" href={u.profile.wcCert} target="_blank" rel="noopener noreferrer">WC cert</a>}
                        {u.profile?.glExpiration && <span className="text-muted-foreground">GL exp {u.profile.glExpiration}</span>}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" variant="outline" onClick={() => setStatus(u.id, 'suspended')}>Reject</Button>
                      <Button size="sm" onClick={() => setStatus(u.id, 'verified')}>Approve</Button>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card id="create-project">
            <CardHeader><CardTitle className="text-base">Create project</CardTitle><CardDescription>Add scope lines and invite parties from the project page.</CardDescription></CardHeader>
            <CardContent>
              <form onSubmit={createProject} className="space-y-3">
                <div><Label className="mb-1.5 block text-sm">Name</Label><Input required value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Unit 3H Renovation" /></div>
                <div><Label className="mb-1.5 block text-sm">Address</Label><Input required value={form.address || ''} onChange={e => setForm({ ...form, address: e.target.value })} /></div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div><Label className="mb-1.5 block text-sm">Type</Label>
                    <Select value={form.type} onValueChange={v => setForm({ ...form, type: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{['Commercial', 'Residential', 'Compliance'].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label className="mb-1.5 block text-sm">Borough</Label>
                    <Select value={form.borough || ''} onValueChange={v => setForm({ ...form, borough: v })}>
                      <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                      <SelectContent>{BOROUGHS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label className="mb-1.5 block text-sm">GMP Ceiling ($)</Label><Input required type="number" value={form.gmpCeiling} onChange={e => setForm({ ...form, gmpCeiling: e.target.value })} /></div>
                  <div><Label className="mb-1.5 block text-sm">Contingency ($)</Label><Input type="number" value={form.contingency} onChange={e => setForm({ ...form, contingency: e.target.value })} /></div>
                </div>
                <div><Label className="mb-1.5 block text-sm">Client email</Label><Input type="email" value={form.clientEmail || ''} onChange={e => setForm({ ...form, clientEmail: e.target.value })} /></div>
                <Button type="submit" disabled={creating} className="w-full">{creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />} Create project</Button>
              </form>
            </CardContent>
          </Card>
        </div>}

        <div className="mt-8 grid gap-6 md:grid-cols-2 [&>*]:min-w-0">
          {!team && <Card>
            <CardHeader><CardTitle className="text-base">Scoping call requests</CardTitle><CardDescription>Leads from the site. There is no handled flag yet, so these are listed rather than chased.</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              {calls.length === 0 && <div className="text-sm text-muted-foreground">No requests yet.</div>}
              {calls.slice(0, 20).map(c => (
                <div key={c.id} className="rounded-lg border border-border p-3 text-sm">
                  <div className="font-medium">{c.fullName} <span className="text-xs text-muted-foreground">· {new Date(c.createdAt).toLocaleDateString()}</span></div>
                  <div className="break-words text-xs text-muted-foreground">{[c.email, c.phone, c.address, c.budget].filter(Boolean).join(' · ')}</div>
                  {c.notes && <div className="mt-1 text-xs text-muted-foreground">{c.notes}</div>}
                </div>
              ))}
            </CardContent>
          </Card>}
          <ChangePassword />
        </div>
      </div>
    </>
  );
}

// The attention list. Severity is decided server-side in lib/admin/console.js —
// this only renders it, so the screen cannot invent an --alert of its own.
function Attention({ items }) {
  if (!items?.length) {
    return (
      <div className="rounded-xl border border-border bg-card p-5">
        <SectionLabel>Needs you</SectionLabel>
        <div className="mt-2 text-sm text-muted-foreground">Nothing is overdue, expiring or failed. Certificates, payments and violation density are all within limits.</div>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4"><SectionLabel>Needs you</SectionLabel></div>
      <ul>
        {items.map(a => (
          <li key={a.id} className="flex items-start gap-4 border-b border-border/40 px-5 py-3.5 last:border-0">
            <Pill tone={a.severity === 'problem' ? 'problem' : 'warn'} className="mt-0.5 shrink-0">
              {a.severity === 'problem' ? 'Action' : 'Watch'}
            </Pill>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{a.title}</div>
              <div className="text-xs text-muted-foreground">{a.detail}</div>
            </div>
            <Button asChild size="sm" variant="ghost" className="shrink-0"><Link href={a.href}>Open <ArrowRight className="ml-1 h-3 w-3" /></Link></Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Tile({ label, value, foot, tone }) {
  const ink = tone === 'problem' ? 'text-alert-ink' : tone === 'warn' ? 'text-sand-ink' : '';
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <SectionLabel>{label}</SectionLabel>
      <Figure size="lg" className={`mt-1.5 ${ink}`}>{value}</Figure>
      {foot && <div className="mt-1 text-xs text-muted-foreground">{foot}</div>}
    </div>
  );
}

function ChangePassword() {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const d = await res.json().catch(() => ({}));
    setSaving(false);
    if (res.ok) { toast.success('Password changed. Other sessions were signed out.'); setCurrent(''); setNew(''); }
    else toast.error(d.error || 'Could not change password');
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Change password</CardTitle><CardDescription>Signs out every other session.</CardDescription></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-3">
          <div><Label className="mb-1.5 block text-sm">Current password</Label><Input type="password" autoComplete="current-password" required value={currentPassword} onChange={e => setCurrent(e.target.value)} /></div>
          <div><Label className="mb-1.5 block text-sm">New password (10+ characters)</Label><Input type="password" autoComplete="new-password" required minLength={10} value={newPassword} onChange={e => setNew(e.target.value)} /></div>
          <Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Update password</Button>
        </form>
      </CardContent>
    </Card>
  );
}
