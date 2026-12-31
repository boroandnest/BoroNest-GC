'use client';

// Staged progress bar: shows which step a job is in, not just a percent.
// Adapted from a staged-progress component to plain JS and the B&N palette.
//   stages   [{ id, label, weight? }]  segment widths follow weight
//   value    0–100 fill (undefined = indeterminate)
//   currentId  force the highlighted stage (otherwise derived from value)
//   status   'running' | 'error' | 'done'
import * as React from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { PHASE_STAGES, projectProgress } from '@/lib/projects/phases';

const TRACK = { sm: 'h-1.5', md: 'h-2.5', lg: 'h-3.5' };
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
// Theme tokens, so the bar reads on the dark console and the light pages.
const DONE = 'hsl(var(--primary) / .55)';
const FILL = 'var(--d-brick, #D9552F)';

function useReducedMotion() {
  const [reduced, setReduced] = React.useState(true);
  React.useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return reduced;
}

function RollingLabel({ text, reduced }) {
  const ref = React.useRef(null);
  const key = typeof text === 'string' || typeof text === 'number' ? String(text) : '';
  React.useLayoutEffect(() => {
    const node = ref.current;
    if (!node || reduced || typeof node.animate !== 'function') return;
    node.animate([{ transform: 'translateY(110%)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 320, easing: EASE });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span className="inline-block overflow-hidden align-bottom"><span ref={ref} className="inline-block">{text}</span></span>;
}

export function StagedProgressBar({
  stages, value, status, currentId, errorStageId, collapseOnComplete = false, onRetry, onComplete,
  size = 'md', showPercent = true, showLabels = true, doneLabel = 'Done', retryLabel = 'Retry', errorLabel = 'On hold',
  label = 'Progress', duration = 500, className = ''
}) {
  const reduced = useReducedMotion();
  const indeterminate = value === undefined;
  const clamped = Math.max(0, Math.min(100, value ?? 0));
  const resolved = status ?? (clamped >= 100 ? 'done' : 'running');
  const totalWeight = stages.reduce((sum, s) => sum + (s.weight ?? 1), 0) || 1;
  let cursor = 0;
  const segments = stages.map(stage => {
    const start = cursor; const width = ((stage.weight ?? 1) / totalWeight) * 100; cursor += width;
    return { stage, start, width, end: cursor };
  });
  const forced = currentId || (resolved === 'error' ? errorStageId : null);
  const current = (forced && segments.find(s => s.stage.id === forced))
    || (resolved === 'done' ? segments[segments.length - 1] : segments.find(s => clamped < s.end - 0.0001) ?? segments[segments.length - 1]);
  const currentIdx = segments.indexOf(current);
  const [collapsed, setCollapsed] = React.useState(false);
  const fillRef = React.useRef(null);
  const headRef = React.useRef(null);
  const previous = React.useRef(clamped);
  const completed = React.useRef(false);
  const flip = clamped < 18;

  React.useLayoutEffect(() => {
    const fill = fillRef.current; const head = headRef.current;
    const from = previous.current; previous.current = clamped;
    if (!fill || indeterminate || from === clamped || reduced || typeof fill.animate !== 'function') return;
    fill.animate([{ width: `${from}%` }, { width: `${clamped}%` }], { duration, easing: EASE });
    head?.animate([{ left: `${from}%` }, { left: `${clamped}%` }], { duration, easing: EASE });
  }, [clamped]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    if (resolved !== 'done') { completed.current = false; setCollapsed(false); return; }
    if (completed.current) return;
    completed.current = true;
    onComplete?.();
    if (collapseOnComplete) { const t = window.setTimeout(() => setCollapsed(true), 700); return () => window.clearTimeout(t); }
  }, [resolved, collapseOnComplete]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useLayoutEffect(() => {
    const fill = fillRef.current;
    if (!fill || !indeterminate || reduced || typeof fill.animate !== 'function') return;
    const a = fill.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(400%)' }], { duration: 1400, iterations: Infinity, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' });
    return () => a.cancel();
  }, [indeterminate, reduced]);

  const percent = Math.round(clamped);
  const stageText = typeof current?.stage.label === 'string' ? current.stage.label : 'stage';
  const fillColor = resolved === 'error' ? 'hsl(var(--destructive))' : resolved === 'done' ? DONE : FILL;

  if (collapsed) {
    return (
      <div className={`inline-flex h-7 items-center gap-1.5 rounded-full bg-muted pl-2 pr-3 text-xs font-medium text-foreground ${className}`}>
        <span className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="size-3" strokeWidth={3} aria-hidden="true" /></span>
        {doneLabel}
      </div>
    );
  }

  return (
    <div data-slot="staged-progress-bar" data-status={resolved} data-stage={current?.stage.id} className={`w-full ${className}`}>
      {!indeterminate && (
        <div className="relative mb-1.5 h-7">
          <div ref={headRef} style={{ left: `${clamped}%` }} className={`absolute top-0 flex h-7 items-center ${flip ? 'translate-x-0' : '-translate-x-full'}`}>
            {resolved === 'error' ? (
              onRetry
                ? <button type="button" onClick={() => current && onRetry(current.stage.id)} className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full bg-destructive/15 px-2.5 text-xs font-medium text-destructive">
                    <RotateCcw className="size-3" aria-hidden="true" />{retryLabel}
                  </button>
                : <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full bg-destructive/15 px-2.5 text-xs font-medium text-destructive">{errorLabel} · {stageText}</span>
            ) : (
              <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold"
                style={resolved === 'done' ? { background: 'hsl(var(--muted))', color: 'hsl(var(--foreground))' } : { background: 'hsl(var(--foreground))', color: 'hsl(var(--background))' }}>
                {resolved === 'done' && <Check className="size-3" strokeWidth={3} style={{ color: DONE }} aria-hidden="true" />}
                <RollingLabel text={resolved === 'done' ? doneLabel : current?.stage.label} reduced={reduced} />
                {showPercent && resolved !== 'done' && <span className="font-mono tabular-nums opacity-70">{percent}%</span>}
              </span>
            )}
          </div>
        </div>
      )}
      <div
        role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={indeterminate ? undefined : percent}
        aria-valuetext={indeterminate ? 'Working' : resolved === 'error' ? `${errorLabel} at ${stageText}` : `${percent}%, ${stageText}`}
        className={`relative w-full overflow-hidden rounded-full ${TRACK[size]}`}
        style={{ background: 'hsl(var(--muted))' }}
      >
        <div className="absolute inset-0 flex gap-0.5" aria-hidden="true">
          {segments.map(seg => (
            <span key={seg.stage.id} style={{ width: `${seg.width}%`, background: resolved === 'error' && seg === current ? 'hsl(var(--destructive) / .3)' : 'hsl(var(--foreground) / .07)' }} className="h-full rounded-full" />
          ))}
        </div>
        <div ref={fillRef} style={{ width: indeterminate ? '25%' : `${clamped}%`, background: fillColor }} className="absolute inset-y-0 left-0 rounded-full" />
      </div>
      {showLabels && (
        <ol className="mt-1.5 flex" aria-hidden="true">
          {segments.map((seg, i) => {
            const isCurrent = seg === current;
            const passed = !indeterminate && (resolved === 'done' || i < currentIdx);
            const color = isCurrent ? (resolved === 'error' ? 'hsl(var(--destructive))' : 'hsl(var(--primary))') : passed ? 'hsl(var(--foreground))' : 'hsl(var(--muted-foreground))';
            return (
              <li key={seg.stage.id} style={{ width: `${seg.width}%`, color }} className="truncate pr-1.5 text-[10px] font-semibold uppercase tracking-[0.1em]" title={typeof seg.stage.label === 'string' ? seg.stage.label : undefined}>
                {seg.stage.label}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

// The project bar everyone sees: client, sub, B&N team, staff, board portal.
export function ProjectProgress({ project, size = 'md', showLabels = true, className = '' }) {
  const { value, phase, status } = projectProgress(project);
  return (
    <StagedProgressBar
      stages={PHASE_STAGES} value={value} currentId={status === 'done' ? undefined : phase} status={status}
      size={size} showLabels={showLabels} doneLabel="Complete" label={`${project?.name || 'Project'} progress`} className={className}
    />
  );
}

export default StagedProgressBar;
