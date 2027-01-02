'use client';

// The homeowner's private Quote Check, laid out like a printed sheet:
// our total highlighted, their other bids below, what still needs matching
// in its own region, and the gap once scope is matched. One sheet, one
// highlight, a handful of rows (Miller, Hick); every row built the same way
// (similarity); each group in its own region (common region, proximity).
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';

const money = n => (n == null ? '—' : `$${Number(n).toLocaleString('en-US')}`);
const SEAFOAM = '#CFE6DC';

export default function QuoteCheckPage() {
  const { token } = useParams();
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    fetch(`/api/quote-check/${encodeURIComponent(token)}`)
      .then(async r => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => setState(ok ? { data: d } : { error: d.error || 'This link is not active' }))
      .catch(() => setState({ error: 'Could not load your Quote Check' }));
  }, [token]);

  return (
    <main className="min-h-screen bg-[#12322C] px-4 py-10 sm:py-16">
      <div className="mx-auto w-full max-w-xl">
        {state.loading && <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-[#F5F1E9]" /></div>}
        {state.error && <p className="rounded-lg bg-[#F5F1E9] p-6 text-center text-[#1b1b1b]">{state.error}</p>}
        {state.data && <Sheet {...state.data} />}
      </div>
    </main>
  );
}

function Sheet({ quoteCheck: qc, publicRef: quoteRef }) {
  const matched = qc.status === 'matched';
  const rule = 'border-t border-[#1b1b1b]/70';
  return (
    <article className="rounded-sm bg-[#F7F4EC] px-7 py-9 text-[#1b1b1b] shadow-2xl sm:px-12 sm:py-12" style={{ fontFamily: 'var(--font-archivo, system-ui)' }}>
      <p className="text-base font-medium sm:text-lg">Boro&amp;Nest Collective</p>
      <h1 className="mt-5 text-[2.4rem] font-bold leading-[1.02] tracking-tight sm:text-6xl" style={{ fontFamily: 'var(--font-newsreader, Georgia, serif)' }}>
        Your {qc.projectLabel} bids
      </h1>
      <p className="mt-3 text-lg sm:text-xl">Private Quote Check{quoteRef ? <span className="text-sm text-[#1b1b1b]/60"> · {quoteRef}</span> : null}</p>

      <div className={`mt-7 ${rule}`} />
      <table className="mt-5 w-full text-lg sm:text-2xl">
        <caption className="sr-only">Quoted totals</caption>
        <tbody>
          <tr style={{ background: SEAFOAM }}>
            <th scope="row" className="px-4 py-3 text-left font-semibold">Boro&amp;Nest</th>
            <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(qc.bnTotal)}</td>
          </tr>
          {qc.bids.map(b => (
            <tr key={b.label} className="border-b border-[#1b1b1b]/70">
              <th scope="row" className="px-4 py-3 text-left font-normal">{b.label}</th>
              <td className="px-4 py-3 text-right tabular-nums">{money(b.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {!matched && qc.openItems.length > 0 && (
        <section className="mt-9 px-6 py-6 sm:px-8" style={{ background: SEAFOAM }} aria-labelledby="needs-matching">
          <h2 id="needs-matching" className="text-3xl font-bold leading-tight tracking-tight sm:text-5xl" style={{ fontFamily: 'var(--font-newsreader, Georgia, serif)' }}>What still needs matching</h2>
          <ul className="mt-4">
            {qc.openItems.map(item => <li key={item} className={`${rule} py-3 text-lg sm:text-xl`}>{item}</li>)}
          </ul>
        </section>
      )}

      {matched && qc.gaps.length > 0 && (
        <section className="mt-9 px-6 py-6 sm:px-8" style={{ background: SEAFOAM }} aria-labelledby="scope-matched">
          <h2 id="scope-matched" className="text-3xl font-bold leading-tight tracking-tight sm:text-5xl" style={{ fontFamily: 'var(--font-newsreader, Georgia, serif)' }}>Scope matched</h2>
          <ul className="mt-4">
            {qc.gaps.map(g => <li key={g.label} className={`${rule} py-3 text-lg sm:text-xl`}>{g.sentence}</li>)}
          </ul>
        </section>
      )}

      <div className={`mt-9 ${rule}`} />
      <p className="mt-4 text-base font-medium sm:text-lg">
        {matched ? 'Scope is matched line by line. These totals compare the same work.' : 'These are quoted totals. Scope review is still open.'}
      </p>
      <p className="mt-3 text-xs text-[#1b1b1b]/70">Prepared privately for you from the bids you shared. Priced for mid-tier finishes; subject to a final in-person review of conditions and your finish selections.</p>
      <a href="/book-call" className="mt-6 inline-flex rounded-full bg-[#12322C] px-5 py-3 text-sm font-semibold text-[#F5F1E9]">Talk it through with us</a>
    </article>
  );
}
