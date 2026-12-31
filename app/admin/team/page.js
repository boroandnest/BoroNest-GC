'use client';

// Team access — admins grant B&N team members (PMs, site foremen, in-house
// architects, field team) a login to the PM dashboard. Team members see every
// project, schedule, document, photo, insurance certificate and building, but
// no revenue: no GMP, contingency, pricing, payments, rate card or estimates.
// That line is enforced server-side (lib/visibility.js, lib/admin/console.js
// teamConsoleView, requireStaff on every money route); this page only manages
// who has the role.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SiteNav from '@/components/site-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Loader2, UserPlus, ShieldCheck, ShieldOff } from 'lucide-react';

const FALLBACK_TITLES = { lead: 'Team Lead', pm: 'Project Manager', foreman: 'Site Foreman', architect: 'In-house Architect', field: 'Field Team' };

export default function TeamAccessPage() {
  const router = useRouter();
  const [team, setTeam] = useState(null);
  const [titles, setTitles] = useState(FALLBACK_TITLES);
  const [form, setForm] = useState({ name: '', email: '', username: '', teamTitle: 'lead' });
  const [issued, setIssued] = useState(null); // { username, tempPassword, name } — shown once
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  async function load() {
    const r = await fetch('/api/admin/team');
    if (r.status === 401) { router.replace('/login?next=/admin/team'); return; }
    if (r.status === 403) { router.replace('/admin'); return; }
    const d = await r.json();
    setTeam(d.team || []);
    if (d.titles) setTitles(d.titles);
  }
  useEffect(() => { load(); }, []);

  async function grant(e) {
    e.preventDefault();
    setSaving(true);
    const r = await fetch('/api/admin/team', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form)
    });
    const d = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) { toast.error(d.error || 'Could not grant access'); return; }
    if (d.tempPassword) setIssued({ username: d.username, tempPassword: d.tempPassword, name: d.member.name });
    else toast.success('Access restored.');
    setForm({ name: '', email: '', username: '', teamTitle: form.teamTitle });
    load();
  }

  async function update(id, patch, okMsg) {
    setBusyId(id);
    const r = await fetch(`/api/admin/team/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    const d = await r.json().catch(() => ({}));
    setBusyId(null);
    if (!r.ok) { toast.error(d.error || 'Could not update'); return; }
    if (d.tempPassword) setIssued({ username: d.member.username, tempPassword: d.tempPassword, name: d.member.name });
    else toast.success(okMsg);
    load();
  }

  return (
    <>
      <SiteNav />
      <div className="container max-w-4xl py-8">
        <Link href="/admin" className="text-sm text-muted-foreground hover:underline">← PM Console</Link>
        <div className="mt-4">
          <div className="font-mono text-[10px] uppercase tracking-[2px] text-[var(--d-brick-lo)]">Internal</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Team access</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Give your PMs, site foremen, in-house architects and field team their own login to the PM dashboard.
            They see every project, schedule, change order (scope and timing), document, photo, certificate and building.
            They never see revenue: no GMP, contingency, pricing, payments, invoices, estimates or rate card.
          </p>
        </div>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">Add a team member</CardTitle>
            <CardDescription>They get an easy username (BNLead1, BNLead2 …) and a starter password to hand over in person. At first sign-in they choose their own password and add a sign-in code from an authenticator app. Only admins and Team Leads can pull live material prices.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={grant} className="grid gap-4 md:grid-cols-[1fr_1fr_1fr_180px_auto] md:items-end">
              <div>
                <Label htmlFor="tm-name">Name</Label>
                <Input id="tm-name" className="mt-1.5" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Marco Reyes" maxLength={120} />
              </div>
              <div>
                <Label htmlFor="tm-email">Work email (optional)</Label>
                <Input id="tm-email" className="mt-1.5" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="marco@boroandnestnyc.com" />
              </div>
              <div>
                <Label htmlFor="tm-user">Username (optional)</Label>
                <Input id="tm-user" className="mt-1.5" value={form.username} onChange={e => setForm({ ...form, username: e.target.value.replace(/[^A-Za-z0-9_.-]/g, '') })} placeholder="Auto: BNLead1, BNPM1 …" maxLength={40} />
              </div>
              <div>
                <Label htmlFor="tm-title">Role</Label>
                <select id="tm-title" className="mt-1.5 h-9 w-full px-2 text-sm" value={form.teamTitle} onChange={e => setForm({ ...form, teamTitle: e.target.value })}>
                  {Object.entries(titles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />} Grant access
              </Button>
            </form>
          </CardContent>
        </Card>

        {issued && (
          <div role="alert" className="mt-6 rounded-xl border-2 border-[var(--d-brick)] bg-[var(--d-forest-2)] p-5">
            <div className="text-sm font-semibold">Sign-in details for {issued.name || issued.username}. Copy them now, they won't be shown again.</div>
            <div className="mt-3 grid gap-2 font-mono text-lg sm:grid-cols-2">
              <div>Username: <span className="select-all">{issued.username}</span></div>
              <div>Starter password: <span className="select-all">{issued.tempPassword}</span></div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">They sign in at boroandnestnyc.com/login, then choose their own password and set up a sign-in code.</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => { navigator.clipboard?.writeText(`Username: ${issued.username}\nPassword: ${issued.tempPassword}`); toast.success('Copied'); }}>Copy</Button>
              <Button size="sm" variant="ghost" onClick={() => setIssued(null)}>Done</Button>
            </div>
          </div>
        )}

        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">Team members</CardTitle>
            <CardDescription>Revoking signs them out everywhere immediately. You can restore access later.</CardDescription>
          </CardHeader>
          <CardContent>
            {!team ? (
              <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin" /></div>
            ) : team.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">No team members yet. Add your first one above.</p>
            ) : (
              <div className="divide-y divide-border">
                {team.map(m => {
                  const revoked = m.status === 'suspended';
                  return (
                    <div key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium">{m.name || m.username || m.email}{m.username && <span className="ml-2 font-mono text-xs text-muted-foreground">{m.username}</span>}</div>
                        <div className="break-words text-xs text-muted-foreground">
                          {m.email && !m.email.endsWith('.invalid') ? `${m.email} · ` : ''}
                          {m.mustChangePassword && !revoked ? 'Starter password not changed yet' : revoked ? 'Access revoked' : !m.hasPassword ? 'Invite sent, no password yet' : !m.totpEnabled ? 'Needs to finish sign-in code setup' : 'Active'}
                        </div>
                      </div>
                      <select
                        aria-label={`Role for ${m.email}`}
                        className="h-9 w-48 px-2 text-sm"
                        value={m.teamTitle || 'field'}
                        disabled={busyId === m.id || revoked}
                        onChange={e => update(m.id, { teamTitle: e.target.value }, 'Role updated')}
                      >
                        {Object.entries(titles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                      {!revoked && m.username && (
                        <Button size="sm" variant="ghost" disabled={busyId === m.id} onClick={() => update(m.id, { resetPassword: true }, 'Password reset')}>Reset password</Button>
                      )}
                      {revoked ? (
                        <Button size="sm" variant="outline" disabled={busyId === m.id} onClick={() => update(m.id, { status: 'verified' }, 'Access restored')}>
                          <ShieldCheck className="mr-1.5 h-4 w-4" /> Restore
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" disabled={busyId === m.id} onClick={() => update(m.id, { status: 'suspended' }, 'Access revoked')}>
                          <ShieldOff className="mr-1.5 h-4 w-4" /> Revoke
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
