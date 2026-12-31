// The seven project phases, in order, with rough weights for how much of a
// typical B&N job each takes. The weights only set how wide each segment of
// the progress bar is; construction is the long one.
export const PHASES = ['Discovery', 'Design', 'Permitting', 'Procurement', 'Construction', 'Punch List', 'Close-Out'];

const WEIGHTS = { Discovery: 1, Design: 1.5, Permitting: 1.5, Procurement: 1, Construction: 4, 'Punch List': 0.8, 'Close-Out': 0.8 };

export const PHASE_STAGES = PHASES.map(label => ({ id: label, label, weight: WEIGHTS[label] }));

// What the bar shows for a project: the fill follows percentComplete (set by
// the PM), the highlighted segment follows the phase. A finished project is
// Close-Out at 100%. A project on hold shows as a stopped (error) bar.
export function projectProgress(p = {}) {
  const value = Math.max(0, Math.min(100, Number(p.percentComplete) || 0));
  const phase = PHASES.includes(p.phase) ? p.phase : PHASES[0];
  const onHold = p.status === 'on_hold' || p.status === 'paused';
  const done = value >= 100 && phase === 'Close-Out';
  return { value, phase, status: onHold ? 'error' : done ? 'done' : 'running' };
}
