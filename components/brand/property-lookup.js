'use client';

// "Thinking of buying?" Buyers enter the address of a place they're
// considering; the server finds the listing and its photos (floorplans are
// usually among them) so B&N can price the work before they own it.
import { useState } from 'react';
import { Loader2, MapPin, ExternalLink, X } from 'lucide-react';
import { StagedProgressBar } from '@/components/brand/staged-progress';

const STAGES = [{ id: 'search', label: 'Finding the listing' }, { id: 'photos', label: 'Reading photos' }, { id: 'done', label: 'Almost done' }];
const money = n => (n ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n) : null);

export default function PropertyLookup({ value, onChange, usePhotos, onUsePhotos }) {
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [miss, setMiss] = useState(false);
  const [big, setBig] = useState(null);

  async function look(e) {
    e?.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setMiss(false);
    try {
      const r = await fetch('/api/quote/property', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Lookup failed. Try again.');
      if (!d.listing) { setMiss(true); onChange({ id: d.id, listing: null, address }); }
      else onChange({ id: d.id, listing: d.listing, address });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const l = value?.listing;
  const field = 'h-11 w-full rounded-md border-2 border-[var(--d-ivory)]/45 bg-[var(--d-forest)] px-3 text-sm text-[var(--d-ivory)] placeholder:text-[var(--d-sage)]/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--d-brick)]';

  return (
    <div className="rounded-xl border-2 border-[var(--d-ivory)]/35 bg-[var(--d-forest-2)] p-4">
      <div className="text-sm font-semibold text-[var(--d-ivory)]">Thinking of buying a place?</div>
      <p className="mt-0.5 text-xs text-[var(--d-sage)]">Enter the address. We pull the listing's photos and floorplan so we can price the renovation before you buy.</p>

      {!l && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="buy-address" className="sr-only">Address of the property</label>
          <input id="buy-address" value={address} onChange={e => setAddress(e.target.value)} disabled={busy}
            onKeyDown={e => { if (e.key === 'Enter') look(e); }}
            placeholder="e.g. 240 E 56th St #4B, New York, NY" maxLength={300} autoComplete="street-address" className={field} />
          <button type="button" onClick={look} disabled={busy || address.trim().length < 6}
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-[var(--d-ivory)] px-5 text-sm font-semibold text-[#12322C] disabled:opacity-50">
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MapPin className="mr-2 h-4 w-4" />} Find the listing
          </button>
        </div>
      )}

      {/* d-console gives the bar its dark-theme colors on this public page */}
      {busy && (
        <div className="d-console mt-4 !bg-transparent">
          <StagedProgressBar stages={STAGES} label="Listing lookup" showPercent={false} />
          <p className="mt-2 text-xs text-[var(--d-sage)]">This can take up to a minute. You can keep filling in the rest of the form.</p>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-xs text-[#F08A62]">{error}</p>}
      {miss && !l && (
        <p className="mt-3 text-xs text-[var(--d-mist)]">We couldn't find a listing at that address. Check the building number, or upload the listing's floorplan and photos below.</p>
      )}

      {l && (
        <div className="mt-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[var(--d-ivory)]">{l.address}</div>
              <div className="text-xs text-[var(--d-mist)]">
                {[money(l.price), l.beds != null && `${l.beds} bd`, l.baths != null && `${l.baths} ba`, l.sqft && `${Number(l.sqft).toLocaleString()} sf`, l.status].filter(Boolean).join(' · ')}
              </div>
              {l.url && <a href={l.url} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--d-sage)] underline">View listing <ExternalLink className="h-3 w-3" /></a>}
            </div>
            <button type="button" onClick={() => { onChange(null); setAddress(''); }} aria-label="Remove this listing" className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-[var(--d-sage)] hover:bg-white/10 hover:text-[var(--d-ivory)]"><X className="h-4 w-4" /></button>
          </div>
          {l.photos?.length > 0 && (
            <ul className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Listing photos">
              {l.photos.slice(0, 12).map((src, i) => (
                <li key={src} className="shrink-0">
                  <button type="button" onClick={() => setBig(src)} aria-label={`Open photo ${i + 1}`} className="block h-20 w-28 overflow-hidden rounded-md border border-[var(--d-hair)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-[var(--d-mist)]">
            <input type="checkbox" checked={usePhotos} onChange={e => onUsePhotos(e.target.checked)} className="h-4 w-4 accent-[var(--d-brick)]" />
            Use this listing's photos and floorplan to price my job
          </label>
        </div>
      )}

      {big && (
        <div role="dialog" aria-modal="true" aria-label="Listing photo" className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={() => setBig(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={big} alt="Listing photo" referrerPolicy="no-referrer" className="max-h-[85vh] max-w-full rounded-lg" />
        </div>
      )}
    </div>
  );
}
