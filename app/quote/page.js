'use client';

// Redesign Direction D · BORO_NEST_REDESIGN_BUILD_SPEC.md §5 (D-Screens §02).
// Playbook §3.1/§3.2/§4, QUOTE_ENGINE_BUILD.md §4. Progressive disclosure:
// the range renders before any contact field is shown — "give the number
// before asking for the email" is the whole point of this page.
//
// Four input sections (1 Space, 2 Size + scope, 3 Timing, 4 You) in one
// continuous scroll rather than a hard multi-step wizard — a deliberate
// simplification from the spec's exact wording, flagged in the PR. The
// sticky brick estimate panel and real radio/checkbox chips are not
// simplified: those are built as the spec describes.
import { Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import DNav from '@/components/redesign/d-nav';
import { toast } from 'sonner';
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';
import { formatMoney } from '@/lib/format';
import FileDrop from '@/components/brand/file-drop';
import FloorplanPicker from '@/components/brand/floorplan-picker';
import PropertyLookup from '@/components/brand/property-lookup';
import Receipt from '@/components/brand/receipt';
import { useImageUpload } from '@/hooks/use-image-upload';
import { BUILDING_ERAS, layoutOf } from '@/lib/quote/layouts';
import { QUOTE_DISCLAIMER } from '@/lib/quote/disclaimer';

const PLAN_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.heic,.dwg';
const QUOTE_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.heic,.doc,.docx,.xls,.xlsx';
const MAX_FILE = 25 * 1024 * 1024;

// Sends one file to /api/quote/attachments with upload progress. Resolves
// with the server's { id, name, size, purpose }.
function sendAttachment(file, purpose, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/quote/attachments');
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      let d = {};
      try { d = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(d); else reject(new Error(d.error || 'Upload failed'));
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and retry.'));
    const fd = new FormData();
    fd.append('file', file);
    fd.append('purpose', purpose);
    xhr.send(fd);
  });
}

const range = r => (r?.openEnded ? `From ${formatMoney(r.totalLo, { cents: false })}` : r ? `${formatMoney(r.totalLo, { cents: false })}–${formatMoney(r.totalHi, { cents: false })}` : '');

const CONDITIONS = [
  { value: 'second_same', label: 'Second-gen, same use' },
  { value: 'second_diff', label: 'Second-gen, different use' },
  { value: 'white_box', label: 'White box / vanilla shell' },
  { value: 'raw', label: 'Raw / unimproved' },
  { value: 'unknown', label: "Haven't been inside yet" }
];

// Residential packages: what the all-in price doesn't cover.
const RESIDENTIAL_EXCLUSIONS = [
  'Fixtures, tile and finishes above the named allowances', 'Hidden conditions behind walls (priced before any extra work starts)',
  'Building or board fees', 'Architect/engineer fees, if your building requires drawings'
];
const EXCLUSIONS = [
  'Kitchen equipment', 'FF&E (furniture, fixtures, equipment)', 'Architect/engineer fees',
  'Permit fees', 'Landlord charges', 'After-hours premiums (shown separately, below, when selected)'
];

const CTA_COPY = {
  model_a_review: { title: 'Next: a Buildability Review', body: 'A site walk before you sign the lease — what the space needs, a firmer budget range, a schedule range, and a go/negotiate/walk recommendation. Credited in full against your build contract if you sign within 90 days.' },
  model_b_review: { title: 'Next: a Buildability Review', body: "This concept is typically built open-book: your trade and material costs at actual cost, our fee disclosed up front, and unused contingency split 50/50 at closeout. A Buildability Review sets the real budget before the GMP is fixed." },
  disqualified: { title: "We're probably not the right fit for this one", body: "Boro & Nest takes on commercial projects from about $75,000 up. A project this size is usually better served by a trade contractor directly rather than a general contractor's overhead. We're glad to point you to one if it helps." },
  multi_site: { title: 'Multi-site review', body: 'Comparing sites for one concept? A Multi-Site Review covers up to 3 candidate locations, credited against the winning site. If this is a multi-unit rollout, ask about the Prototype Cost Book too.' },
  quote_check: { title: 'Holding a bid already? Get a free second opinion', body: "Upload the quote you have and we'll return a one-page review within 2 business days: $/sf against NYC benchmarks, line items that look high or low, and what's missing." }
};

export default function QuotePage() {
  return (
    <Suspense fallback={null}>
      <Quote />
    </Suspense>
  );
}

function Quote() {
  const searchParams = useSearchParams();
  const presetTier = searchParams.get('custom') === '1' ? 'custom' : (searchParams.get('tier') || '');

  const [meta, setMeta] = useState(null);
  const [done, setDone] = useState(false); // true once captured -> show the CTA screen
  const [segment, setSegment] = useState('commercial');
  const [form, setForm] = useState({ conceptKey: '', sqft: 1200, borough: 'manhattan', condition: 'second_same', cooking: false, afterHours: false, existingHood: false, existingGrease: false, existingExhaust: false, floors: '', holdingCompetingBid: false, multiUnit: false, serviceTierKey: presetTier });
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [captured, setCaptured] = useState(null);
  const [contact, setContact] = useState({ contactName: '', contactEmail: '', contactPhone: '', company: '', leaseStatus: '', targetOpen: '', wantsCall: false });
  const [layoutKey, setLayoutKey] = useState(null);
  const [property, setProperty] = useState(null); // { id, listing, address } from /api/quote/property
  const [usePropertyPhotos, setUsePropertyPhotos] = useState(true);
  const [buildingEra, setBuildingEra] = useState('');
  const [uploads, setUploads] = useState([]); // { id, name, size, type, purpose, status, progress, error, serverId, file }
  const [wantsRendering, setWantsRendering] = useState(false);
  const [renderingNotes, setRenderingNotes] = useState('');
  const [roomPhoto, setRoomPhoto] = useState({ status: 'idle', serverId: null });
  const seq = useRef(0);

  const patchUpload = (id, patch) => setUploads(list => list.map(u => (u.id === id ? { ...u, ...patch } : u)));
  const startUpload = useCallback(async item => {
    patchUpload(item.id, { status: 'uploading', progress: 0, error: undefined });
    try {
      const d = await sendAttachment(item.file, item.purpose, p => patchUpload(item.id, { progress: p }));
      patchUpload(item.id, { status: 'done', progress: 100, serverId: d.id });
    } catch (e) {
      patchUpload(item.id, { status: 'error', error: e.message });
    }
  }, []);
  const addFiles = useCallback((files, purpose) => {
    const items = files.map(file => ({ id: `u${seq.current++}`, name: file.name, size: file.size, type: file.type, purpose, file, status: 'uploading', progress: 0 }));
    setUploads(list => [...list, ...items]);
    items.forEach(startUpload);
    if (purpose === 'competing_quote') setForm(f => ({ ...f, holdingCompetingBid: true }));
  }, [startUpload]);
  const removeUpload = item => setUploads(list => list.filter(u => u.id !== item.id));

  const photo = useImageUpload({
    onUpload: async (_url, file) => {
      setRoomPhoto({ status: 'uploading', serverId: null });
      try { const d = await sendAttachment(file, 'room_photo'); setRoomPhoto({ status: 'done', serverId: d.id }); }
      catch (e) { setRoomPhoto({ status: 'error', serverId: null }); toast.error(e.message); }
    },
    onRemove: () => setRoomPhoto({ status: 'idle', serverId: null })
  });
  const plans = uploads.filter(u => u.purpose === 'floorplan');
  const quotesHeld = uploads.filter(u => u.purpose === 'competing_quote');
  const stillUploading = uploads.some(u => u.status === 'uploading') || roomPhoto.status === 'uploading';


  useEffect(() => {
    fetch('/api/quote/meta').then(r => r.json()).then(d => {
      setMeta(d);
      // Residential first when the card has any residential packages.
      const first = d.concepts?.find(c => c.segment === 'residential') || d.concepts?.[0];
      if (d.available && first) { setSegment(first.segment || 'commercial'); setForm(f => ({ ...f, conceptKey: first.conceptKey })); }
    });
  }, []);

  const concept = meta?.concepts?.find(c => c.conceptKey === form.conceptKey);
  const perProject = concept?.priceBasis === 'project';
  const hasResidential = !!meta?.concepts?.some(c => c.segment === 'residential');
  const shownConcepts = (meta?.concepts || []).filter(c => !hasResidential || (c.segment || 'commercial') === segment);

  // Receipt lines for the live quote preview (before anything is saved).
  const previewLayout = segment === 'residential' ? layoutOf(layoutKey) : null;
  const previewItems = !quote?.result ? [] : [
    { id: 'pkg', name: concept?.label || 'Your project', description: quote.result.serviceTier?.name || (quote.result.priceBasis === 'project' ? 'All-in package' : `${Number(form.sqft).toLocaleString()} sf · ${form.borough === 'manhattan' ? 'Manhattan' : 'Outer borough'}`), display: quote.result.noPublishedBand ? 'Case by case' : range(quote.result) },
    ...(property?.listing ? [{ id: 'property', name: 'Property you are buying', description: property.listing.address, display: usePropertyPhotos && property.listing.photos?.length ? `${property.listing.photos.length} photos` : 'Noted' }] : []),
    ...(previewLayout ? [{ id: 'layout', name: `Layout: ${previewLayout.label}`, description: previewLayout.sqft, display: 'Noted' }] : []),
    ...(buildingEra ? [{ id: 'era', name: `Building: ${BUILDING_ERAS[buildingEra]}`, display: 'Noted' }] : []),
    ...uploads.filter(u => u.status === 'done' && u.purpose === 'floorplan').map(u => ({ id: u.id, name: 'Quote on your floorplan', description: u.name, display: 'Attached' })),
    ...uploads.filter(u => u.status === 'done' && u.purpose === 'competing_quote').map(u => ({ id: u.id, name: 'Quote comparison', description: u.name, display: 'Free' })),
    ...(wantsRendering ? [{ id: 'render', name: 'Rendering + phone consultation', description: 'Free on your first request', display: 'Free' }] : [])
  ];
  function pickSegment(seg) {
    setSegment(seg);
    const first = (meta?.concepts || []).find(c => (c.segment || 'commercial') === seg);
    if (first) setForm(f => ({ ...f, conceptKey: first.conceptKey }));
    setQuote(null);
  }

  // Packages need nothing but the pick: price them as soon as one is chosen.
  useEffect(() => {
    if (!perProject || !form.conceptKey) return;
    getRange();
  }, [form.conceptKey, form.borough, perProject]); // eslint-disable-line react-hooks/exhaustive-deps

  async function getRange(e) {
    e?.preventDefault();
    setBusy(true);
    const r = await fetch('/api/quote/calculate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, sqft: perProject ? undefined : Number(form.sqft), floors: form.floors || undefined })
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) setQuote(d);
    else toast.error(d.error || 'Could not calculate a range');
  }

  async function saveQuote(e) {
    e.preventDefault();
    if (!quote) { toast.error('See your range first'); return; }
    if (stillUploading) { toast.error('Give your files a moment to finish uploading'); return; }
    setBusy(true);
    const attachmentIds = [...uploads.filter(u => u.serverId).map(u => u.serverId), ...(wantsRendering && roomPhoto.serverId ? [roomPhoto.serverId] : [])];
    const r = await fetch('/api/quote/capture', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form, sqft: perProject ? undefined : Number(form.sqft), floors: form.floors || undefined, rateCardVersion: quote.rateCardVersion, ...contact,
        layoutKey: segment === 'residential' ? layoutKey : null, buildingEra: buildingEra || null, attachmentIds,
        propertyLookupId: property?.id || null, usePropertyPhotos,
        wantsComparison: quotesHeld.length > 0, wantsRendering, renderingNotes: wantsRendering ? renderingNotes : ''
      })
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) { setCaptured(d); setDone(true); }
    else toast.error(d.error || 'Could not save');
  }

  if (!meta) return <><DNav /><div className="flex min-h-[50vh] items-center justify-center bg-[var(--d-forest)]"><Loader2 className="h-6 w-6 animate-spin text-[var(--d-brick-lo)]" /></div></>;

  if (!meta.available) {
    return (
      <>
        <DNav />
        <div className="bg-[var(--d-forest)] text-[var(--d-ivory)]">
          <div className="container max-w-xl py-16 text-center">
            <h1 className="text-2xl tracking-tight">The calculator is temporarily unavailable</h1>
            <p className="mt-2 text-sm text-[var(--d-mist)]">Please reach out directly and we'll get you a number.</p>
            <a href="/book-call" className="mt-6 inline-flex h-12 items-center rounded-full bg-[var(--d-brick)] px-6 text-sm font-semibold">Book a scoping call</a>
          </div>
        </div>
      </>
    );
  }

  const result = quote?.result;
  const cta = captured?.cta;

  if (done && cta) {
    const r = captured.result || result;
    const layout = layoutOf(captured.layoutKey);
    const sentPlans = (captured.attachments || []).filter(a => a.purpose === 'floorplan');
    const sentQuotes = (captured.attachments || []).filter(a => a.purpose === 'competing_quote');
    const items = [
      { id: 'pkg', name: concept?.label || 'Your project', description: r?.serviceTier?.name || (r?.priceBasis === 'project' ? 'All-in package' : `${Number(form.sqft).toLocaleString()} sf · ${form.borough === 'manhattan' ? 'Manhattan' : 'Outer borough'}`), display: r?.noPublishedBand ? 'Case by case' : range(r) },
      ...(captured.property ? [{ id: 'property', name: 'Property you are buying', description: captured.property.address, display: captured.property.usePhotos && captured.property.photos ? `${captured.property.photos} photos` : 'Noted' }] : []),
      ...(layout ? [{ id: 'layout', name: `Layout: ${layout.label}`, description: layout.sqft, display: 'Noted' }] : []),
      ...(captured.buildingEra ? [{ id: 'era', name: `Building: ${BUILDING_ERAS[captured.buildingEra]}`, display: 'Noted' }] : []),
      ...sentPlans.map((a, i) => ({ id: `plan${i}`, name: 'Quote on your floorplan', description: a.filename, display: 'Received' })),
      ...sentQuotes.map((a, i) => ({ id: `cmp${i}`, name: 'Quote comparison', description: a.filename, display: 'Free' })),
      ...(captured.callRequested ? [{ id: 'call-req', name: 'Custom call requested', description: 'We call within 2 business hours', display: 'Free' }] : []),
      ...(captured.rendering ? [
        { id: 'render', name: 'Rendering of the finished space', description: captured.rendering.free ? 'First request · our team designs it after review' : 'Additional rendering · priced before we start', display: captured.rendering.free ? 'Free' : 'Quoted separately' },
        ...(captured.rendering.consultation ? [{ id: 'call', name: 'Phone consultation', description: 'We walk you through the rendering and quote', display: 'Free' }] : [])
      ] : [])
    ];
    return (
      <>
        <DNav />
        <div className="bg-[var(--d-forest)] text-[var(--d-ivory)]">
          <div className="container max-w-5xl py-12 pb-28">
            <div className="grid items-start gap-10 lg:grid-cols-[1fr,420px]">
              <div className="rounded-xl border border-[var(--d-hair)] bg-[var(--d-forest-2)] p-6">
                <h1 className="text-xl font-bold" style={{ fontFamily: 'var(--font-archivo)' }}>{CTA_COPY[cta].title}</h1>
                {captured.publicRef && <p className="mt-1 text-xs text-[var(--d-sage)]" style={{ fontFamily: 'var(--font-plex-mono)' }}>Reference: {captured.publicRef}</p>}
                <p className="mt-4 text-sm text-[var(--d-mist)]">{CTA_COPY[cta].body}</p>
                {(sentPlans.length > 0 || captured.rendering) && (
                  <p className="mt-3 text-sm text-[var(--d-mist)]">
                    {sentPlans.length > 0 && 'We have your floorplan and will price against it. '}
                    {captured.rendering && (captured.rendering.free
                      ? 'Your free rendering request is in. Our team designs it and calls you to walk through it with your quote.'
                      : 'Your rendering request is in. Additional renderings are priced separately; we will confirm the price before starting.')}
                  </p>
                )}
                {captured.floorplansDropped > 0 && (
                  <p className="mt-3 rounded-lg border border-[#F08A62]/50 bg-[var(--d-brick)]/10 p-3 text-sm text-[var(--d-mist)]">
                    Each customer can send up to 2 floorplans before signing, so {captured.floorplansDropped} extra {captured.floorplansDropped > 1 ? 'files were' : 'file was'} not saved. Email admin@boroandnestnyc.com if we need to see more.
                  </p>
                )}
                {cta === 'model_a_review' && <a href="/book-call" className="mt-6 block w-full rounded-full bg-[var(--d-brick)] py-3 text-center text-sm font-semibold">Book a Buildability Review — {concept?.isFnb ? '$2,250' : '$1,250'}</a>}
                {cta === 'model_b_review' && <a href="/book-call" className="mt-6 block w-full rounded-full bg-[var(--d-brick)] py-3 text-center text-sm font-semibold">Book a Buildability Review</a>}
                {cta === 'disqualified' && <a href="/services" className="mt-6 block w-full rounded-full border border-[var(--d-hair)] py-3 text-center text-sm font-semibold">See what we do take on</a>}
                {cta === 'multi_site' && <a href="/book-call" className="mt-6 block w-full rounded-full bg-[var(--d-brick)] py-3 text-center text-sm font-semibold">Book a Multi-Site Review — $4,500</a>}
                {cta === 'quote_check' && (sentQuotes.length > 0
                  ? <p className="mt-6 rounded-lg border border-[var(--d-sage)]/40 bg-[var(--d-sage)]/10 p-3 text-sm text-[var(--d-mist)]">We have the quote you're holding. Your one-page comparison arrives within 2 business days.</p>
                  : <a href="/book-call" className="mt-6 block w-full rounded-full bg-[var(--d-brick)] py-3 text-center text-sm font-semibold">Upload your quote for a free Quote Check</a>)}
              </div>
              <Receipt
                reference={captured.publicRef}
                refLabel="QUOTE"
                kicker="your quote"
                metaRight={new Date().toLocaleDateString('en-US')}
                items={items}
                total={{ label: r?.priceBasis === 'project' ? 'Quoted price' : 'Quoted range', display: r?.noPublishedBand ? 'After walk-through' : range(r) }}
                actionLabel="Book your on-site visit"
                actionHref="/book-call"
                disclaimer={QUOTE_DISCLAIMER}
                footer={captured.callRequested ? 'We will call you within 2 business hours to talk through a custom scope.' : 'Need something custom? Reply to your quote email and we will call you.'}
              />
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <DNav />
      <div className="bg-[var(--d-forest)] pb-28 text-[var(--d-ivory)]">
        <div className="container max-w-6xl py-8 sm:py-12">
          <div className="text-xs uppercase tracking-[0.2em] text-[var(--d-brick-lo)]" style={{ fontFamily: 'var(--font-plex-mono)' }}>Published price guide</div>
          <h1 className="mt-1 font-[900] tracking-tight" style={{ fontFamily: 'var(--font-archivo)', fontSize: 'clamp(28px, 4vw, 44px)' }}>What will your project cost?</h1>
          <p className="mt-2 text-sm text-[var(--d-mist)]">Pick a package and get an instant quote, free, before you give us anything. Priced for mid-tier finishes; your price is locked in at the on-site visit.</p>

          <div className="mt-10 grid gap-8 lg:grid-cols-[1fr,380px]">
            {/* Inputs — four labeled sections, one continuous scroll. */}
            <form onSubmit={getRange} className="space-y-10">
              <FormSection n="1" label="Space">
                {hasResidential && (
                  <>
                    <FieldLabel>Project type</FieldLabel>
                    <ChipGroup>
                      <Chip name="segment" value="residential" checked={segment === 'residential'} onChange={() => pickSegment('residential')}>Residential</Chip>
                      <Chip name="segment" value="commercial" checked={segment === 'commercial'} onChange={() => pickSegment('commercial')}>Commercial</Chip>
                    </ChipGroup>
                  </>
                )}
                <FieldLabel className={hasResidential ? 'mt-6' : ''}>{segment === 'residential' ? 'Project' : 'Concept'}</FieldLabel>
                <ChipGroup>
                  {shownConcepts.map(c => (
                    <Chip key={c.conceptKey} name="conceptKey" value={c.conceptKey} checked={form.conceptKey === c.conceptKey} onChange={() => setForm(f => ({ ...f, conceptKey: c.conceptKey }))}>{c.label}</Chip>
                  ))}
                </ChipGroup>

                <FieldLabel className="mt-6">Borough</FieldLabel>
                <ChipGroup>
                  <Chip name="borough" value="manhattan" checked={form.borough === 'manhattan'} onChange={() => setForm(f => ({ ...f, borough: 'manhattan' }))}>Manhattan</Chip>
                  <Chip name="borough" value="outer" checked={form.borough === 'outer'} onChange={() => setForm(f => ({ ...f, borough: 'outer' }))}>Outer borough</Chip>
                </ChipGroup>

                {/* On phones the quote sits below the form; jump straight to it. */}
                {result && perProject && (
                  <a href="#your-quote" className="mt-5 flex items-center justify-between rounded-xl border-2 border-[var(--d-brick)] bg-[var(--d-brick)]/15 px-4 py-3 text-sm font-semibold lg:hidden">
                    <span>Your quote: {result.noPublishedBand ? 'case by case' : range(result)}</span><span aria-hidden="true">View →</span>
                  </a>
                )}

                {!perProject && <>
                <FieldLabel className="mt-6">Current condition</FieldLabel>
                <ChipGroup>
                  {CONDITIONS.map(c => (
                    <Chip key={c.value} name="condition" value={c.value} checked={form.condition === c.value} onChange={() => setForm(f => ({ ...f, condition: c.value }))}>{c.label}</Chip>
                  ))}
                </ChipGroup>
                </>}

                {meta.serviceTiers?.length > 0 && (
                  <>
                    <FieldLabel className="mt-6">Build package</FieldLabel>
                    <ChipGroup>
                      <Chip name="tier" value="" checked={!form.serviceTierKey} onChange={() => setForm(f => ({ ...f, serviceTierKey: '' }))}>Not sure yet</Chip>
                      {meta.serviceTiers.map(t => (
                        <Chip key={t.key} name="tier" value={t.key} checked={form.serviceTierKey === t.key} onChange={() => setForm(f => ({ ...f, serviceTierKey: t.key }))}>{t.name}</Chip>
                      ))}
                      <Chip name="tier" value="custom" checked={form.serviceTierKey === 'custom'} onChange={() => setForm(f => ({ ...f, serviceTierKey: 'custom' }))}>Custom / bespoke</Chip>
                    </ChipGroup>
                    <p className="mt-2 text-xs text-[var(--d-sage)]">Changes the add-on costs only, never the per-sf rate. <a href="/pricing" className="underline">Compare packages</a>.</p>
                  </>
                )}
              </FormSection>

              <FormSection n="2" label="Size + scope">
                {perProject ? (
                  <p className="text-sm text-[var(--d-mist)]">{concept?.label} is a fixed-price package, so there's no square footage to enter. We confirm the final price after a quick look at the space.</p>
                ) : (<>
                <FieldLabel>Square footage — {Number(form.sqft).toLocaleString()} sf</FieldLabel>
                <input
                  type="range" min="200" max="15000" step="100" value={form.sqft}
                  onChange={e => setForm(f => ({ ...f, sqft: e.target.value }))}
                  className="mt-2 w-full accent-[var(--d-brick)]"
                  aria-valuetext={`${Number(form.sqft).toLocaleString()} square feet`}
                />
                </>)}

                {concept?.isFnb && (
                  <div className="mt-6 space-y-3 rounded-md border border-[var(--d-hair)] p-4">
                    <FieldLabel>Food &amp; beverage</FieldLabel>
                    <Toggle checked={form.cooking} onChange={v => setForm(f => ({ ...f, cooking: v }))}>Cooking on site</Toggle>
                    {form.cooking && <>
                      <Toggle checked={form.existingHood} onChange={v => setForm(f => ({ ...f, existingHood: v }))}>Existing hood I can reuse</Toggle>
                      <Toggle checked={form.existingGrease} onChange={v => setForm(f => ({ ...f, existingGrease: v }))}>Existing grease interceptor</Toggle>
                      <Toggle checked={form.existingExhaust} onChange={v => setForm(f => ({ ...f, existingExhaust: v }))}>Existing exhaust riser</Toggle>
                      {!form.existingExhaust && (
                        <div className="pt-1">
                          <FieldLabel>Floors in the building</FieldLabel>
                          <input type="number" min="1" value={form.floors} onChange={e => setForm(f => ({ ...f, floors: e.target.value }))}
                            className="mt-1 w-full rounded-md border border-[var(--d-hair)] bg-[var(--d-forest-2)] px-3 py-2 text-sm text-[var(--d-ivory)]" />
                        </div>
                      )}
                    </>}
                  </div>
                )}

                <div className="mt-4 space-y-3">
                  {!perProject && <Toggle checked={form.afterHours} onChange={v => setForm(f => ({ ...f, afterHours: v }))}>Work must happen after hours</Toggle>}
                  <Toggle checked={form.holdingCompetingBid} onChange={v => setForm(f => ({ ...f, holdingCompetingBid: v }))}>I'm already holding a quote from another GC</Toggle>
                  <Toggle checked={form.multiUnit} onChange={v => setForm(f => ({ ...f, multiUnit: v }))}>This is one of several sites / units</Toggle>
                </div>

                {/* Packages price themselves on pick; only per-sf concepts need this. */}
                <button type="submit" disabled={busy} className={`mt-6 h-12 w-full items-center justify-center rounded-full bg-[var(--d-brick)] text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60 ${perProject ? 'hidden' : 'flex'}`}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} See the range
                </button>
              </FormSection>

              <FormSection n="3" label="Plans, quotes + renderings">
                <p className="mb-5 text-sm text-[var(--d-mist)]">All optional. A floorplan gets you a tighter number; a quote you're holding gets a free side-by-side comparison.</p>
                <div className="mb-6">
                  <PropertyLookup value={property} onChange={setProperty} usePhotos={usePropertyPhotos} onUsePhotos={setUsePropertyPhotos} />
                </div>
                {segment === 'residential' && <>
                  <FieldLabel>Which layout is closest to yours?</FieldLabel>
                  <FloorplanPicker value={layoutKey} onChange={setLayoutKey} />
                  {layoutKey && <p className="mt-2 text-xs text-[var(--d-sage)]">{layoutOf(layoutKey)?.note}</p>}
                </>}

                <FieldLabel className={segment === 'residential' ? 'mt-6' : ''}>Building</FieldLabel>
                <ChipGroup>
                  {Object.entries(BUILDING_ERAS).map(([k, label]) => (
                    <Chip key={k} name="era" value={k} checked={buildingEra === k} onChange={() => setBuildingEra(k)}>{label}</Chip>
                  ))}
                </ChipGroup>

                <div className="mt-6 grid gap-5 md:grid-cols-2">
                  <div>
                    <FieldLabel>Quote on your current floorplan</FieldLabel>
                    <FileDrop
                      id="floorplan-drop" multiple maxFiles={2} accept={PLAN_ACCEPT} maxSize={MAX_FILE} compact
                      title="Drop your floorplan or browse" hint="Up to 2 floorplans per customer · PDF, photo, or DWG"
                      files={plans} onFiles={f => addFiles(f, 'floorplan')} onFileRemove={removeUpload} onRetry={startUpload}
                    />
                  </div>
                  <div>
                    <FieldLabel>Compare a quote you're holding</FieldLabel>
                    <FileDrop
                      id="compare-drop" multiple maxFiles={3} accept={QUOTE_ACCEPT} maxSize={MAX_FILE} compact
                      title="Drop the other quote or browse" hint="PDF, photo, Word or Excel · up to 25 MB"
                      files={quotesHeld} onFiles={f => addFiles(f, 'competing_quote')} onFileRemove={removeUpload} onRetry={startUpload}
                    />
                  </div>
                </div>

                <div className="mt-6 rounded-xl border-2 border-[var(--d-ivory)]/35 bg-[var(--d-forest-2)] p-4">
                  <Toggle checked={wantsRendering} onChange={setWantsRendering}>
                    <span><span className="font-semibold text-[var(--d-ivory)]">Add a rendering to my quote</span><span className="block text-xs text-[var(--d-sage)]">Free on your first request, with a phone consultation. Our team designs it after you send this and walks you through it.</span></span>
                  </Toggle>
                  {wantsRendering && (
                    <div className="mt-4 grid gap-4 sm:grid-cols-[180px,1fr]">
                      <div>
                        <input type="file" accept="image/*" className="sr-only" ref={photo.fileInputRef} onChange={photo.handleFileChange} aria-label="Room photo" />
                        {!photo.previewUrl ? (
                          <button type="button" onClick={photo.handleThumbnailClick}
                            onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f?.type.startsWith('image/')) photo.handleFile(f); }}
                            className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[var(--d-ivory)]/45 bg-[var(--d-forest)] text-center hover:border-[var(--d-ivory)]/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--d-brick)]">
                            <span className="rounded-full bg-[var(--d-forest-2)] p-2.5"><ImagePlus className="h-5 w-5 text-[var(--d-mist)]" /></span>
                            <span className="text-xs font-medium text-[var(--d-ivory)]">Photo of the room today</span>
                            <span className="text-[11px] text-[var(--d-sage)]">optional</span>
                          </button>
                        ) : (
                          <div className="group relative h-36 overflow-hidden rounded-lg border border-[var(--d-hair)]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photo.previewUrl} alt="Your room" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                              <button type="button" onClick={photo.handleThumbnailClick} aria-label="Replace photo" className="grid h-9 w-9 place-items-center rounded-md bg-[var(--d-ivory)] text-[#12322C]"><Upload className="h-4 w-4" /></button>
                              <button type="button" onClick={photo.handleRemove} aria-label="Remove photo" className="grid h-9 w-9 place-items-center rounded-md bg-[var(--d-brick)] text-white"><Trash2 className="h-4 w-4" /></button>
                            </div>
                            <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px]">
                              {roomPhoto.status === 'uploading' ? 'Uploading…' : roomPhoto.status === 'done' ? 'Uploaded' : roomPhoto.status === 'error' ? 'Upload failed' : ''}
                            </span>
                          </div>
                        )}
                      </div>
                      <div>
                        <label htmlFor="render-notes" className="mb-1 block text-xs text-[var(--d-sage)]">What should it look like? (finishes, colors, a link to a photo you like)</label>
                        <textarea id="render-notes" rows={5} maxLength={1000} value={renderingNotes} onChange={e => setRenderingNotes(e.target.value)}
                          placeholder="e.g. white oak floors, matte black fixtures, zellige tile in the shower"
                          className="w-full rounded-md border-2 border-[var(--d-ivory)]/45 bg-[var(--d-forest)] px-3 py-2 text-sm text-[var(--d-ivory)] placeholder:text-[var(--d-sage)]/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--d-brick)]" />
                      </div>
                    </div>
                  )}
                </div>
              </FormSection>

              <FormSection n="4" label="Timing">
                <FieldLabel>Lease status</FieldLabel>
                <ChipGroup>
                  <Chip name="lease" value="" checked={!contact.leaseStatus} onChange={() => setContact(c => ({ ...c, leaseStatus: '' }))}>Prefer not to say</Chip>
                  <Chip name="lease" value="not_looking" checked={contact.leaseStatus === 'not_looking'} onChange={() => setContact(c => ({ ...c, leaseStatus: 'not_looking' }))}>Not actively looking</Chip>
                  <Chip name="lease" value="touring" checked={contact.leaseStatus === 'touring'} onChange={() => setContact(c => ({ ...c, leaseStatus: 'touring' }))}>Touring spaces</Chip>
                  <Chip name="lease" value="loi" checked={contact.leaseStatus === 'loi'} onChange={() => setContact(c => ({ ...c, leaseStatus: 'loi' }))}>LOI signed</Chip>
                  <Chip name="lease" value="signed" checked={contact.leaseStatus === 'signed'} onChange={() => setContact(c => ({ ...c, leaseStatus: 'signed' }))}>Lease signed</Chip>
                </ChipGroup>
                <FieldLabel className="mt-6">Target open date</FieldLabel>
                <input type="date" value={contact.targetOpen} onChange={e => setContact(c => ({ ...c, targetOpen: e.target.value }))}
                  className="mt-1 w-full max-w-xs rounded-md border border-[var(--d-hair)] bg-[var(--d-forest-2)] px-3 py-2 text-sm text-[var(--d-ivory)]" />
              </FormSection>
            </form>

            {/* Estimate panel — brick, sticky on desktop, static on mobile. Server-sourced only. */}
            <aside className="lg:sticky lg:top-24 lg:self-start">
              {/* The quote, as a receipt, the moment a package is picked. Saving
                  it with a name and email is optional. */}
              {result && (
                <div id="your-quote" className="mb-6 flex scroll-mt-24 justify-center">
                  <Receipt
                    kicker="your quote"
                    metaRight={new Date().toLocaleDateString('en-US')}
                    items={previewItems}
                    total={{ label: result.priceBasis === 'project' ? 'Quoted price' : 'Quoted range', display: result.noPublishedBand ? 'After walk-through' : range(result) }}
                    actionLabel="Save & email this quote"
                    actionHref="#save-quote"
                    secondaryLabel="Request a custom call"
                    onSecondary={() => {
                      setContact(c => ({ ...c, wantsCall: true }));
                      document.getElementById('save-quote')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    disclaimer={QUOTE_DISCLAIMER}
                    footer="Floorplans and photos are optional. They tighten the number; you don't need them to get a quote."
                  />
                </div>
              )}
              <div className="rounded-xl border border-[var(--d-brick)] bg-[var(--d-brick)]/15 p-6">
                {!result ? (
                  <p className="text-sm text-[var(--d-ivory)]/80">Pick a package and your quote appears here. For commercial spaces, add the square footage and tap "See the range".</p>
                ) : result.noPublishedBand ? (
                  <div>
                    <div className="text-xs uppercase tracking-widest text-[var(--d-brick-lo)]" style={{ fontFamily: 'var(--font-plex-mono)' }}>{concept?.label}</div>
                    <div className="mt-1 text-2xl font-bold">Quoted case by case</div>
                    <p className="mt-2 text-sm text-[var(--d-ivory)]/80">This concept carries enough unknowns that a per-sf range would mislead more than it helps — we price it after a walk-through, open-book.</p>
                  </div>
                ) : (
                  <div>
                    <div className="text-xs uppercase tracking-widest text-[var(--d-brick-lo)]" style={{ fontFamily: 'var(--font-plex-mono)' }}>{concept?.label} — order of magnitude</div>
                    <div className="mt-1 text-3xl font-[900]" style={{ fontFamily: 'var(--font-archivo)' }}>
                      {result.openEnded ? `From ${formatMoney(result.totalLo, { cents: false })}` : `${formatMoney(result.totalLo, { cents: false })}–${formatMoney(result.totalHi, { cents: false })}`}
                    </div>
                    {result.priceBasis === 'project'
                      ? <p className="mt-1 text-xs text-[var(--d-ivory)]/70">All-in package price. Final number confirmed after a quick look at the space, with every allowance named.</p>
                      : <p className="mt-1 text-xs text-[var(--d-ivory)]/70">${result.psfLo}–${result.psfHi}/sf, plus a separate contingency line — never folded into the per-sf number.</p>}

                    <div className="mt-3 inline-flex items-center rounded-full border border-[var(--d-ivory)]/30 px-2 py-0.5 text-[10px] uppercase tracking-widest">
                      Model {result.model}
                    </div>
                    {result.modelReason && <p className="mt-1 text-xs text-[var(--d-ivory)]/70">{result.modelReason}</p>}

                    {result.marketLo && (
                      <p className="mt-3 text-xs text-[var(--d-ivory)]/70">Published NYC market range: ${result.marketLo}–${result.marketHi}/sf.</p>
                    )}

                    {result.serviceTier && (
                      <div className="mt-3 border-t border-[var(--d-ivory)]/20 pt-3">
                        <div className="text-xs font-semibold">{result.serviceTier.name} — included above</div>
                        <p className="text-xs text-[var(--d-ivory)]/70">{result.serviceTier.feeLabel}</p>
                        {result.serviceTier.addOns.map(a => (
                          <div key={a.label} className="mt-1 flex items-center justify-between text-xs text-[var(--d-ivory)]/70">
                            <span>{a.label}</span>
                            <span>{a.atCost ? 'at cost + 10%' : `${formatMoney(a.lo, { cents: false })}–${formatMoney(a.hi, { cents: false })}`}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-3 border-t border-[var(--d-ivory)]/20 pt-3 text-xs text-[var(--d-ivory)]/70">
                      <div className="mb-1 font-semibold text-[var(--d-ivory)]">Not included</div>
                      <ul className="list-disc space-y-0.5 pl-4">
                        {(result.segment === 'residential' ? RESIDENTIAL_EXCLUSIONS : EXCLUSIONS).map(x => <li key={x}>{x}</li>)}
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 4 "You" — only the screen that asks for contact info, per spec. */}
              {result && (
                <form id="save-quote" onSubmit={saveQuote} className="mt-6 scroll-mt-24 space-y-3 rounded-xl border border-[var(--d-hair)] bg-[var(--d-forest-2)] p-6">
                  <div className="text-xs uppercase tracking-[0.2em] text-[var(--d-brick-lo)]" style={{ fontFamily: 'var(--font-plex-mono)' }}>5 · Save your quote (optional)</div>
                  <p className="text-xs text-[var(--d-sage)]">Your quote is above. Add your details to get it emailed with a quote number. Your price is locked in at the on-site visit.</p>
                  <label className="flex cursor-pointer items-start gap-2 rounded-lg border-2 border-[var(--d-ivory)]/35 p-3 text-sm">
                    <input type="checkbox" checked={contact.wantsCall} onChange={e => setContact(c => ({ ...c, wantsCall: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-[var(--d-brick)]" />
                    <span><span className="font-semibold text-[var(--d-ivory)]">Request a custom call</span><span className="block text-xs text-[var(--d-sage)]">For a scope the packages don't cover. We call within 2 business hours.</span></span>
                  </label>
                  {(plans.length > 0 || quotesHeld.length > 0 || wantsRendering) && (
                    <p className="text-xs text-[var(--d-mist)]">Sending with it: {[plans.length && `${plans.length} floorplan${plans.length > 1 ? 's' : ''}`, quotesHeld.length && `${quotesHeld.length} quote${quotesHeld.length > 1 ? 's' : ''} to compare`, wantsRendering && 'a rendering request'].filter(Boolean).join(', ')}.</p>
                  )}
                  <TextField label="Name" required value={contact.contactName} onChange={v => setContact(c => ({ ...c, contactName: v }))} />
                  <TextField label="Email" type="email" value={contact.contactEmail} onChange={v => setContact(c => ({ ...c, contactEmail: v }))} />
                  <TextField label={contact.wantsCall ? 'Phone (so we can call you)' : 'Phone'} required={contact.wantsCall} value={contact.contactPhone} onChange={v => setContact(c => ({ ...c, contactPhone: v }))} />
                  <TextField label="Company (optional)" value={contact.company} onChange={v => setContact(c => ({ ...c, company: v }))} />
                  <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center rounded-full bg-[var(--d-brick)] text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60">
                    {(busy || stillUploading) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {stillUploading ? 'Finishing uploads…' : contact.wantsCall ? 'Save my quote & request a call' : 'Send me the breakdown'}
                  </button>
                </form>
              )}
            </aside>
          </div>

          <div className="mt-10 border-t border-[var(--d-hair)] pt-4 text-xs text-[var(--d-sage)]">
            Published ranges are Manhattan-basis. Rate card v{meta.version}, effective {meta.effectiveFrom}.
          </div>
        </div>
      </div>
    </>
  );
}

function FormSection({ n, label, children }) {
  return (
    <section>
      <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[var(--d-brick-lo)]" style={{ fontFamily: 'var(--font-plex-mono)' }}>
        <span className="grid h-5 w-5 place-items-center rounded-full border border-[var(--d-brick-lo)] text-[10px]">{n}</span>
        {label}
      </div>
      {children}
    </section>
  );
}

function FieldLabel({ children, className = '' }) {
  return <div className={`mb-2 text-sm font-medium text-[var(--d-ivory)] ${className}`}>{children}</div>;
}

function ChipGroup({ children }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

// A real radio input, visually hidden, behind a <label><span> chip —
// keyboard/screen-reader native, :focus-visible kept on the span.
function Chip({ name, value, checked, onChange, children }) {
  return (
    <label className="cursor-pointer">
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="peer sr-only" />
      <span className="inline-block rounded-full border border-[var(--d-hair)] px-3 py-1.5 text-sm text-[var(--d-mist)] transition-colors peer-checked:border-[var(--d-brick)] peer-checked:bg-[var(--d-brick)] peer-checked:text-[var(--d-ivory)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--d-brick)]">
        {children}
      </span>
    </label>
  );
}

// A real checkbox, same visually-hidden-behind-a-chip pattern.
function Toggle({ checked, onChange, children }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--d-mist)]">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="peer sr-only" />
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded border border-[var(--d-hair)] text-[var(--d-ivory)] peer-checked:border-[var(--d-brick)] peer-checked:bg-[var(--d-brick)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--d-brick)]">
        {checked && '✓'}
      </span>
      {children}
    </label>
  );
}

function TextField({ label, value, onChange, type = 'text', required = false }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-[var(--d-sage)]">{label}</label>
      <input
        id={id} type={type} required={required} value={value} onChange={e => onChange(e.target.value)}
        className="w-full rounded-md border border-[var(--d-hair)] bg-[var(--d-forest)] px-3 py-2 text-sm text-[var(--d-ivory)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--d-brick)]"
      />
    </div>
  );
}
