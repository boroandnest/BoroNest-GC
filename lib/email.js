import { Resend } from 'resend';
import { getSiteSettings } from './settings';

const apiKey = process.env.RESEND_API_KEY;
// The sending domain itself — requires that domain to be verified in Resend
// (DNS records added there). Not admin-editable: an unverified domain just
// fails every send, so this stays an env var set at the hosting level.
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'Nest <onboarding@resend.dev>';
const DEFAULT_REPLY_TO = process.env.RESEND_REPLY_TO || 'jdavis@boroandnestnyc.com';
const DEFAULT_ADMIN_EMAIL = process.env.ADMIN_EMAIL || DEFAULT_REPLY_TO;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://boroandnestnyc.com';

// Where replies and new-request alerts go. Admin-editable (app/admin/settings)
// so this can change without a redeploy; env vars above are only the fallback.
async function resolveEmailRouting() {
  try {
    const s = await getSiteSettings();
    return { replyTo: s.replyToEmail || DEFAULT_REPLY_TO, adminEmail: s.adminNotifyEmail || DEFAULT_ADMIN_EMAIL };
  } catch (e) {
    console.error('Site settings lookup failed, using env defaults for email routing:', e);
    return { replyTo: DEFAULT_REPLY_TO, adminEmail: DEFAULT_ADMIN_EMAIL };
  }
}

export const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let resend = null;
if (apiKey) {
  try { resend = new Resend(apiKey); } catch (e) { console.error('Resend init failed', e); }
}

export async function sendInvitationEmail({ toEmail, projectName, invitedByName, roleLabel, message }) {
  if (!resend) { console.warn('Resend not configured'); return { skipped: true }; }
  const acceptUrl = `${APP_URL}/login?next=/dashboard`;
  const { replyTo } = await resolveEmailRouting();
  try {
    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: toEmail,
      reply_to: replyTo,
      subject: `You're invited to the ${projectName} project room — Boro & Nest`,
      html: buildInvitationHtml({
        projectName: escapeHtml(projectName),
        invitedByName: escapeHtml(invitedByName),
        roleLabel: escapeHtml(roleLabel),
        message: escapeHtml(message),
        acceptUrl
      })
    });
    if (error) { console.error('Resend send error:', error); return { error: error.message }; }
    return { id: data?.id };
  } catch (e) {
    console.error('Resend exception:', e);
    return { error: e.message };
  }
}

export async function sendScopingCallNotice({ contactName, projectAddress, adminEmail, phone, budget, notes }) {
  if (!resend) return { skipped: true };
  const { replyTo, adminEmail: defaultAdminEmail } = await resolveEmailRouting();
  try {
    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: adminEmail || defaultAdminEmail,
      reply_to: replyTo,
      subject: `New scoping call request — ${String(contactName || 'client').slice(0, 80)}`,
      html: `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;line-height:1.6;color:#111827">
        <h2 style="color:#2563EB">New Scoping Call Request</h2>
        <p><strong>Name:</strong> ${escapeHtml(contactName) || 'N/A'}<br/>
        <strong>Phone:</strong> ${escapeHtml(phone) || 'N/A'}<br/>
        <strong>Project address:</strong> ${escapeHtml(projectAddress) || 'N/A'}<br/>
        <strong>Budget:</strong> ${escapeHtml(budget) || 'N/A'}</p>
        ${notes ? `<p><strong>Notes:</strong><br/>${escapeHtml(notes)}</p>` : ''}
        <p>Log in to the admin console for full details.</p>
      </div>`
    });
    if (error) return { error: error.message };
    return { id: data?.id };
  } catch (e) { return { error: e.message }; }
}

export async function sendMagicLinkEmail({ toEmail, name, token }) {
  if (!resend) { console.warn('Resend not configured — cannot send sign-in link'); return { skipped: true }; }
  const url = `${APP_URL}/auth/confirm?token=${encodeURIComponent(token)}`;
  const { replyTo } = await resolveEmailRouting();
  try {
    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: toEmail,
      reply_to: replyTo,
      subject: 'Your Boro & Nest sign-in link',
      html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px 20px;line-height:1.6;color:#16241F;background:#F6F2EC">
        <div style="font-family:'Playfair Display',Georgia,serif;font-size:22px;color:#253D35;margin-bottom:24px">Boro &amp; Nest</div>
        <p>Hi ${escapeHtml(name) || 'there'},</p>
        <p>Use the button below to sign in to your Boro &amp; Nest workspace. This link works once and expires in 15 minutes.</p>
        <a href="${url}" style="display:inline-block;background:#253D35;color:#F6F2EC;padding:12px 24px;border-radius:6px;text-decoration:none;font-family:'JetBrains Mono',monospace;font-size:12px;letter-spacing:2px;text-transform:uppercase">Sign in</a>
        <p style="font-size:12px;color:#5b6660;margin-top:24px">If you didn't request this, you can ignore this email — nobody can sign in without the link.</p>
      </div>`
    });
    if (error) { console.error('Resend send error:', error); return { error: error.message }; }
    return { id: data?.id };
  } catch (e) {
    console.error('Resend exception:', e);
    return { error: e.message };
  }
}

export async function sendPasswordResetEmail({ toEmail, name, token }) {
  if (!resend) { console.warn('Resend not configured — cannot send reset link'); return { skipped: true }; }
  const url = `${APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  const { replyTo } = await resolveEmailRouting();
  try {
    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: toEmail,
      reply_to: replyTo,
      subject: 'Reset your Boro & Nest password',
      html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px 20px;line-height:1.6;color:#16241F;background:#F6F2EC">
        <div style="font-family:'Playfair Display',Georgia,serif;font-size:22px;color:#253D35;margin-bottom:24px">Boro &amp; Nest</div>
        <p>Hi ${escapeHtml(name) || 'there'},</p>
        <p>Use the button below to set a new password. This link works once and expires in 30 minutes.</p>
        <a href="${url}" style="display:inline-block;background:#253D35;color:#F6F2EC;padding:12px 24px;border-radius:6px;text-decoration:none;font-family:'JetBrains Mono',monospace;font-size:12px;letter-spacing:2px;text-transform:uppercase">Reset password</a>
        <p style="font-size:12px;color:#5b6660;margin-top:24px">If you didn't request this, you can ignore this email — your password hasn't changed.</p>
      </div>`
    });
    if (error) { console.error('Resend send error:', error); return { error: error.message }; }
    return { id: data?.id };
  } catch (e) {
    console.error('Resend exception:', e);
    return { error: e.message };
  }
}

// B&N team access (admin grants a PM / foreman / architect / field login).
// Reuses the single-use password-reset token as the "set your password" link.
export async function sendTeamInviteEmail({ toEmail, name, titleLabel, invitedByName, token }) {
  if (!resend) { console.warn('Resend not configured — cannot send team invite'); return { skipped: true }; }
  const url = `${APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  const { replyTo } = await resolveEmailRouting();
  try {
    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: toEmail,
      reply_to: replyTo,
      subject: 'You have access to the Boro & Nest PM dashboard',
      html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px 20px;line-height:1.6;color:#16241F;background:#F6F2EC">
        <div style="font-family:'Playfair Display',Georgia,serif;font-size:22px;color:#253D35;margin-bottom:24px">Boro &amp; Nest</div>
        <p>Hi ${escapeHtml(name) || 'there'},</p>
        <p>${escapeHtml(invitedByName) || 'Boro &amp; Nest'} gave you access to the PM dashboard as <strong>${escapeHtml(titleLabel)}</strong>. You'll see every project, schedule, document, insurance certificate and building on file.</p>
        <p>Set your password to get started. After that you'll add a sign-in code from an authenticator app (Google Authenticator, 1Password, Authy).</p>
        <a href="${url}" style="display:inline-block;background:#253D35;color:#F6F2EC;padding:12px 24px;border-radius:6px;text-decoration:none;font-family:'JetBrains Mono',monospace;font-size:12px;letter-spacing:2px;text-transform:uppercase">Set your password</a>
        <p style="font-size:12px;color:#5b6660;margin-top:24px">This link works once and expires in 30 minutes. If it expires, go to ${escapeHtml(APP_URL)}/forgot-password and enter this email address.</p>
      </div>`
    });
    if (error) { console.error('Resend send error:', error); return { error: error.message }; }
    return { id: data?.id };
  } catch (e) {
    console.error('Resend exception:', e);
    return { error: e.message };
  }
}

export async function sendPasswordChangedNotice({ toEmail, name }) {
  if (!resend) return { skipped: true };
  const { replyTo } = await resolveEmailRouting();
  try {
    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: toEmail,
      reply_to: replyTo,
      subject: 'Your Boro & Nest password was changed',
      html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;line-height:1.6;color:#16241F">
        <p>Hi ${escapeHtml(name) || 'there'},</p>
        <p>Your Boro &amp; Nest password was just changed. Every other device you were signed in on has been signed out.</p>
        <p>If this wasn't you, <a href="${APP_URL}/forgot-password">reset your password</a> right away and contact us.</p>
      </div>`
    });
    if (error) return { error: error.message };
    return { id: data?.id };
  } catch (e) { return { error: e.message }; }
}

const TIER_SUBJECT = {
  day30: 'expires in 30 days',
  day7: 'expires in 7 days — renew now',
  expired: 'has EXPIRED — crew cannot be assigned'
};

export async function sendCoiExpiryNotice({ to, tier, daysOut, holderName, projectName, expiresOn }) {
  if (!resend) return { skipped: true };
  const { replyTo } = await resolveEmailRouting();
  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to,
    reply_to: replyTo,
    subject: `Insurance certificate for ${String(holderName).slice(0, 80)} ${TIER_SUBJECT[tier]}`,
    html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;line-height:1.6;color:#16241F">
      <p><strong>${escapeHtml(holderName)}</strong>'s certificate of insurance for <strong>${escapeHtml(projectName)}</strong> ${tier === 'expired' ? 'expired on' : 'expires on'} <strong>${escapeHtml(expiresOn)}</strong>${tier === 'expired' ? '' : ` (${daysOut} day${daysOut === 1 ? '' : 's'})`}.</p>
      ${tier === 'expired' ? '<p>Future-dated work has been unassigned. Work already in progress is flagged for the project manager — it has not been stopped.</p>' : '<p>Upload a renewed certificate in the Boro &amp; Nest workspace (Project → Insurance). Buildings require it in advance.</p>'}
      <p><a href="${APP_URL}/dashboard">Open the workspace</a></p>
    </div>`
  });
  if (error) return { error: error.message };
  return { id: data?.id };
}

export async function sendReleaseFailureNotice({ milestone, payee, reason }) {
  if (!resend) return { skipped: true };
  const { replyTo, adminEmail } = await resolveEmailRouting();
  const { error } = await resend.emails.send({
    from: FROM_EMAIL,
    to: adminEmail,
    reply_to: replyTo,
    subject: `Milestone payment NOT released — ${String(milestone.title || milestone.name || '').slice(0, 80)}`,
    html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;line-height:1.6;color:#16241F">
      <p>The release job could not pay <strong>${escapeHtml(payee?.company || payee?.name || payee?.email || 'the payee')}</strong> for milestone <strong>${escapeHtml(milestone.title || milestone.name)}</strong>.</p>
      <p>Reason: <strong>${escapeHtml(reason)}</strong>. It will not be retried automatically — resolve it, then use “Retry release” on the project's milestones page.</p>
    </div>`
  });
  return error ? { error: error.message } : { ok: true };
}

function buildInvitationHtml({ projectName, invitedByName, roleLabel, message, acceptUrl }) {
  return `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#0A0E1A;font-family:Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#F5F7FA">
  <div style="max-width:600px;margin:0 auto;padding:40px 20px">
    <div style="font-size:22px;font-weight:800;color:#F5F7FA;margin-bottom:32px">Boro <span style="color:#2563EB">&amp;</span> Nest <span style="font-size:11px;color:#94A3B8;letter-spacing:0.15em;margin-left:6px">COLLECTIVE</span></div>
    <div style="background:#12172A;border:1px solid #1F2740;border-radius:12px;padding:32px">
      <div style="font-size:11px;font-weight:600;letter-spacing:0.15em;text-transform:uppercase;color:#2563EB">Project Room Invitation</div>
      <h1 style="font-size:24px;font-weight:700;margin:12px 0 8px;color:#F5F7FA">You've been invited to<br/>${projectName}</h1>
      <p style="color:#94A3B8;font-size:15px;line-height:1.5;margin:16px 0"><strong style="color:#F5F7FA">${invitedByName}</strong> invited you to join the <strong style="color:#F5F7FA">${projectName}</strong> project room as a <strong style="color:#93B4FF">${roleLabel}</strong>.</p>
      ${message ? `<div style="background:#0A0E1A;border-left:3px solid #2563EB;padding:12px 16px;border-radius:4px;margin:20px 0;color:#C0C7D2;font-size:14px;font-style:italic">"${message}"</div>` : ''}
      <p style="color:#94A3B8;font-size:14px">Once you accept, you'll have access to messages, documents, milestones, photos, and change orders for this project.</p>
      <a href="${acceptUrl}" style="display:inline-block;background:#2563EB;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;margin-top:20px">Accept Invitation →</a>
      <p style="color:#7B8494;font-size:12px;margin-top:24px">If you don't have an account yet, create one at <a href="${acceptUrl}" style="color:#93B4FF">${acceptUrl}</a> using this email address.</p>
    </div>
    <div style="text-align:center;margin-top:24px;color:#7B8494;font-size:11px">© Boro &amp; Nest Collective · NYC · <a href="https://boroandnestnyc.com" style="color:#7B8494">boroandnestnyc.com</a></div>
  </div>
</body></html>`;
}

// Nest's approved messages (reminders and updates). Plain text body,
// wrapped in the standard layout; the body was already checked by
// lib/agent/policy.js guard() before it gets here.
export async function sendNestMessage({ to, subject, body }) {
  if (!resend) return { skipped: true, error: 'Email is not configured (RESEND_API_KEY)' };
  const { replyTo } = await resolveEmailRouting();
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;line-height:1.6;color:#16241F">${
    String(body || '').split(/\n{2,}/).map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('')
  }<p style="color:#5b6b66;font-size:12px">Boro &amp; Nest · GC &amp; home improvement contractor · DCWP #2128370</p></div>`;
  try {
    const { data, error } = await resend.emails.send({ from: FROM_EMAIL, to, reply_to: replyTo, subject: String(subject || '').slice(0, 200), html });
    if (error) return { error: error.message };
    return { id: data?.id };
  } catch (e) { return { error: e.message }; }
}

// True when mail would go out from Resend's shared test sender, which only
// delivers to the Resend account owner. Shown on the Nest page so staff
// know why messages aren't arriving.
export const usingResendTestSender = () => /@resend\.dev>?$/i.test(FROM_EMAIL);
