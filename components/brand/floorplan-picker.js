'use client';

// "Which layout is closest to yours?" Schematic tiles of standard NYC
// apartment layouts (lib/quote/layouts.js). Real radio inputs behind the
// tiles, so keyboard and screen readers work.
import { LAYOUTS } from '@/lib/quote/layouts';

export function LayoutPlan({ plan, className = '', labels = true }) {
  // Outer wall hugs the rooms, so a railroad reads as a long narrow strip.
  const x0 = Math.min(...plan.map(r => r[1])); const y0 = Math.min(...plan.map(r => r[2]));
  const x1 = Math.max(...plan.map(r => r[1] + r[3])); const y1 = Math.max(...plan.map(r => r[2] + r[4]));
  return (
    <svg viewBox="-2 -2 104 68" className={className} role="img" aria-hidden="true">
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="none" stroke="currentColor" strokeWidth="2.4" />
      {plan.map(([name, x, y, w, h], i) => (
        <g key={`${name}-${i}`}>
          <rect x={x} y={y} width={w} height={h} fill="none" stroke="currentColor" strokeWidth="1" />
          {labels && w >= 9 && h >= 8 && (
            <text x={x + w / 2} y={y + h / 2} textAnchor="middle" dominantBaseline="middle" fontSize={Math.min(4, (w - 2) / (name.length * 0.62))} fill="currentColor" style={{ fontFamily: 'var(--font-plex-mono, monospace)', textTransform: 'uppercase' }}>
              {name}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export default function FloorplanPicker({ value, onChange, name = 'layout' }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {LAYOUTS.map(l => {
        const checked = value === l.key;
        return (
          <label key={l.key} className="cursor-pointer">
            <input type="radio" name={name} value={l.key} checked={checked} onChange={() => onChange(checked ? null : l.key)} onClick={() => checked && onChange(null)} className="peer sr-only" />
            <span className={`flex h-full flex-col rounded-xl border-2 p-2.5 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--d-brick)] ${checked ? 'border-[var(--d-brick)] bg-[var(--d-brick)]/15' : 'border-[var(--d-ivory)]/35 bg-[var(--d-forest-2)] hover:border-[var(--d-ivory)]/70'}`}>
              <span className={`block rounded-md bg-[var(--d-paper)] p-1.5 ${checked ? 'text-[var(--d-brick)]' : 'text-[#12322C]'}`}>
                <LayoutPlan plan={l.plan} className="h-auto w-full" />
              </span>
              <span className="mt-2 text-sm font-semibold text-[var(--d-ivory)]">{l.label}</span>
              <span className="text-[11px] text-[var(--d-mist)]">{l.sqft} · {l.rooms}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
