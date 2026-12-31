'use client';

// Drag-and-drop upload zone with validation, per-file progress, retry and
// remove. Adapted from PrequelUI Animate's FileDrop (MIT) to plain JS and the
// B&N dark palette. Pass `files` to control the list (the quote page does,
// because it uploads each file as soon as it lands).
import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

const cn = (...a) => a.filter(Boolean).join(' ');

const LABELS = {
  drop: 'Release to upload', uploaded: 'Uploaded', failed: 'failed', retry: 'Retry', remove: 'Remove', open: 'Open',
  progress: 'Upload progress for', summary: 'uploaded', uploading: 'Uploading', complete: 'Upload complete',
  uploadError: 'Upload error', ready: 'ready', limit: 'You can upload up to', rejectedType: 'is not an accepted file type.', tooLarge: 'is larger than'
};

export function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const e = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const v = bytes / Math.pow(1024, e);
  return `${v >= 10 || e === 0 ? Math.round(v) : Math.round(v * 10) / 10} ${units[e]}`;
}
function extensionOf(name) {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot + 1) : '';
  return ext ? ext.slice(0, 4).toUpperCase() : 'FILE';
}
function fileTone(name, type = '') {
  const ext = extensionOf(name).toLowerCase();
  if (type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'heic'].includes(ext)) return { background: 'rgba(143,188,169,.18)', color: '#8FBCA9' };
  if (ext === 'pdf') return { background: 'rgba(217,85,47,.2)', color: '#F08A62' };
  if (ext === 'dwg') return { background: 'rgba(214,180,120,.2)', color: '#E3C48D' };
  return { background: 'rgba(245,241,233,.1)', color: '#CFE0D8' };
}
export function matchesAccept(file, accept) {
  if (!accept) return true;
  const name = file.name.toLowerCase(); const type = (file.type || '').toLowerCase();
  return accept.split(',').map(p => p.trim().toLowerCase()).some(p => {
    if (!p) return false;
    if (p === '*' || p === '*/*') return true;
    if (p.startsWith('.')) return name.endsWith(p);
    if (p.endsWith('/*')) return type.startsWith(p.slice(0, -1));
    return type === p;
  });
}

const Icon = {
  upload: <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-5"><path d="M12 16V5m0 0L8 9m4-4 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /><path d="M4.5 15.5v2A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5v-2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>,
  x: <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-3.5"><path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>,
  alert: <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="size-4"><path d="M10 3.2 17 16H3z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="M10 8v3.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /><circle cx="10" cy="13.6" r="0.9" fill="currentColor" /></svg>,
  retry: <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-3.5"><path d="M13 8a5 5 0 1 1-1.6-3.7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /><path d="M13 2.8V5h-2.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  eye: <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-3.5"><path d="M1.6 8S3.9 3.8 8 3.8 14.4 8 14.4 8 12.1 12.2 8 12.2 1.6 8 1.6 8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /><circle cx="8" cy="8" r="1.9" stroke="currentColor" strokeWidth="1.4" /></svg>
};

function Spinner({ reduce }) {
  return (
    <motion.svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-4 text-[var(--d-brick-lo)]"
      animate={reduce ? undefined : { rotate: 360 }} transition={reduce ? undefined : { repeat: Infinity, duration: 0.9, ease: 'linear' }}>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
      <path d="M20.5 12A8.5 8.5 0 0 0 12 3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </motion.svg>
  );
}
function CheckMark({ reduce }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="size-4">
      <motion.path d="M4.5 10.4 8 14l7.5-8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduce ? { duration: 0 } : { duration: 0.32, ease: [0.23, 1, 0.32, 1] }} />
    </svg>
  );
}

const iconBtn = 'flex size-7 shrink-0 items-center justify-center rounded-md text-[var(--d-sage)] transition-colors hover:bg-white/10 hover:text-[var(--d-ivory)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--d-brick)] disabled:pointer-events-none disabled:opacity-40';

function FileRow({ item, reduce, disabled, onRemove, onRetry, onOpen }) {
  const status = item.status ?? 'idle';
  const uploading = status === 'uploading';
  const done = status === 'done';
  const failed = status === 'error' || Boolean(item.error);
  const progress = typeof item.progress === 'number' ? Math.min(100, Math.max(0, item.progress)) : null;
  return (
    <li data-status={failed ? 'error' : status} className="flex flex-col gap-2 rounded-xl border border-[var(--d-hair)] bg-[var(--d-forest)]/60 px-3 py-2.5 text-[var(--d-ivory)]">
      <div className="flex items-center gap-3">
        {item.thumbnail
          ? <span className="relative size-9 shrink-0 overflow-hidden rounded-lg border border-[var(--d-hair)]"><img src={item.thumbnail} alt="" aria-hidden="true" className="h-full w-full object-cover" /></span>
          : <span aria-hidden="true" style={fileTone(item.name, item.type)} className="flex size-9 shrink-0 items-center justify-center rounded-lg text-[10px] font-semibold tracking-wide">{extensionOf(item.name)}</span>}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{item.name}</p>
          <p className="flex items-center gap-1.5 text-xs text-[var(--d-sage)]">
            <span className="tabular-nums">{formatSize(item.size)}</span>
            {item.tag && <><span aria-hidden="true">·</span><span>{item.tag}</span></>}
            {uploading && progress !== null && <><span aria-hidden="true">·</span><span className="tabular-nums text-[var(--d-brick-lo)]">{Math.round(progress)}%</span></>}
            {done && <><span aria-hidden="true">·</span><span className="text-[var(--d-sage)]">{LABELS.uploaded}</span></>}
          </p>
        </div>
        <span aria-hidden="true" className={cn('flex size-6 shrink-0 items-center justify-center', done && 'text-[var(--d-sage)]', failed && 'text-[#F08A62]')}>
          {uploading ? <Spinner reduce={reduce} /> : done ? <CheckMark reduce={reduce} /> : failed ? Icon.alert : null}
        </span>
        {onOpen && <button type="button" disabled={disabled} aria-label={`${LABELS.open} ${item.name}`} onClick={() => onOpen(item)} className={iconBtn}>{Icon.eye}</button>}
        {failed && onRetry && <button type="button" disabled={disabled} aria-label={`${LABELS.retry} ${item.name}`} onClick={() => onRetry(item)} className={iconBtn}>{Icon.retry}</button>}
        <button type="button" disabled={disabled} aria-label={`${LABELS.remove} ${item.name}`} onClick={() => onRemove(item)} className={cn(iconBtn, '-mr-1')}>{Icon.x}</button>
      </div>
      {uploading && progress !== null && (
        <span role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-label={`${LABELS.progress} ${item.name}`} className="block h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <motion.span className="block h-full rounded-full bg-[var(--d-brick)]" initial={false} animate={{ width: `${progress}%` }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 26 }} />
        </span>
      )}
      {failed && item.error && <p role="alert" className="text-xs leading-relaxed text-[#F08A62]">{item.error}</p>}
    </li>
  );
}

export function FileDrop({
  onFiles, onFileRemove, onRetry, onFileOpen, onError, accept, multiple = false, maxSize, maxFiles, disabled = false,
  files, title = 'Drop a file or browse', hint, icon, className, showSummary = true, compact = false, id
}) {
  const reduce = useReducedMotion() ?? false;
  const inputRef = React.useRef(null);
  const dragDepth = React.useRef(0);
  const [internal, setInternal] = React.useState([]);
  const [dragging, setDragging] = React.useState(false);
  const [error, setError] = React.useState(null);
  const hintId = React.useId(); const errorId = React.useId();
  const controlled = files !== undefined;
  const items = controlled ? files : internal;
  const itemsRef = React.useRef(items); itemsRef.current = items;

  const acceptFiles = React.useCallback(list => {
    if (!list || disabled) return;
    const incoming = Array.from(list);
    if (!incoming.length) return;
    const limit = multiple ? Math.max(1, maxFiles ?? Infinity) : 1;
    const room = multiple ? Math.max(0, limit - itemsRef.current.length) : 1;
    if (room === 0) { const m = `${LABELS.limit} ${limit} file${limit === 1 ? '' : 's'}.`; setError(m); onError?.(m); return; }
    const batch = incoming.slice(0, room);
    for (const file of batch) {
      let reason = null;
      if (!matchesAccept(file, accept)) reason = `${file.name} ${LABELS.rejectedType}`;
      else if (maxSize !== undefined && file.size > maxSize) reason = `${file.name} ${LABELS.tooLarge} ${formatSize(maxSize)}.`;
      if (reason) { setError(reason); onError?.(reason); return; }
    }
    setError(null);
    if (!controlled) {
      const added = batch.map((f, i) => ({ id: `${Date.now()}-${i}`, name: f.name, size: f.size, type: f.type, status: 'idle' }));
      setInternal(prev => (multiple ? [...prev, ...added].slice(0, limit) : added));
    }
    onFiles?.(batch);
  }, [accept, controlled, disabled, maxFiles, maxSize, multiple, onError, onFiles]);

  const remove = item => {
    if (disabled) return;
    setError(null);
    if (!controlled) setInternal(prev => prev.filter(e => e.id !== item.id));
    onFileRemove?.(item);
  };

  const uploading = items.some(i => i.status === 'uploading');
  const doneCount = items.filter(i => i.status === 'done').length;
  const failedCount = items.filter(i => i.status === 'error' || i.error).length;
  const overall = items.length ? Math.round(items.reduce((s, i) => s + (i.status === 'done' ? 100 : i.status === 'error' || i.error ? 0 : (i.progress ?? 0)), 0) / items.length) : 0;
  const allDone = items.length > 0 && doneCount === items.length;
  const stateStyle = error
    ? 'border-[#F08A62]/70 bg-[#D9552F]/10'
    : dragging ? 'border-[var(--d-brick)] bg-[var(--d-brick)]/10'
      : allDone ? 'border-[var(--d-sage)]/60 bg-[var(--d-sage)]/5'
        : 'border-[var(--d-ivory)]/45 bg-[var(--d-forest-2)] hover:border-[var(--d-ivory)]/80';

  return (
    <div
      id={id}
      className={cn('flex w-full flex-col gap-3', className)}
      onDragEnter={e => { if (disabled || !Array.from(e.dataTransfer.types).includes('Files')) return; e.preventDefault(); dragDepth.current += 1; setDragging(true); }}
      onDragOver={e => { if (disabled) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDragging(true); }}
      onDragLeave={e => { if (disabled) return; e.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
      onDrop={e => { e.preventDefault(); if (disabled) return; dragDepth.current = 0; setDragging(false); acceptFiles(e.dataTransfer.files); }}
    >
      <input ref={inputRef} type="file" accept={accept} multiple={multiple} disabled={disabled} tabIndex={-1} aria-hidden="true" className="sr-only"
        onChange={e => { acceptFiles(e.target.files); e.target.value = ''; }} />
      <button
        type="button" disabled={disabled} aria-label={title} aria-busy={uploading || undefined} aria-invalid={!!error || undefined}
        aria-describedby={cn(hint ? hintId : '', error ? errorId : '') || undefined}
        onClick={() => !disabled && inputRef.current?.click()}
        className={cn('group relative flex w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--d-brick)] disabled:cursor-not-allowed disabled:opacity-50', compact ? 'gap-2 px-4 py-5' : 'gap-3 px-6 py-8', stateStyle)}
      >
        <motion.span className={cn('flex items-center justify-center rounded-xl border border-[var(--d-hair)] bg-[var(--d-forest)] text-[var(--d-ivory)]', compact ? 'size-10' : 'size-12')}
          initial={false} animate={dragging && !reduce ? { y: -4, scale: 1.05 } : { y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 24 }}>
          {icon ?? Icon.upload}
        </motion.span>
        <span className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-[var(--d-ivory)]">{title}</span>
          {hint && <span id={hintId} className="text-xs leading-relaxed text-[var(--d-mist)]">{hint}</span>}
        </span>
        <AnimatePresence>
          {dragging && !disabled && (
            <motion.span key="overlay" aria-hidden="true" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl bg-[var(--d-forest)]/90 px-4 text-center">
              <span className="text-[var(--d-brick-lo)]">{Icon.upload}</span>
              <span className="text-sm font-semibold text-[var(--d-ivory)]">{LABELS.drop}</span>
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      {showSummary && items.length > 1 && (
        <div className="flex flex-col gap-2 px-1">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="tabular-nums text-[var(--d-sage)]">{doneCount} of {items.length} {LABELS.summary}</span>
            <span className="flex items-center gap-2 tabular-nums">
              {failedCount > 0 && <span className="text-[#F08A62]">{failedCount} {LABELS.failed}</span>}
              <span className="text-[var(--d-sage)]">{overall}%</span>
            </span>
          </div>
          <span aria-hidden="true" className="block h-1 w-full overflow-hidden rounded-full bg-white/10">
            <motion.span className="block h-full rounded-full bg-[var(--d-brick)]" initial={false} animate={{ width: `${overall}%` }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 30 }} />
          </span>
        </div>
      )}

      {items.length > 0 && (
        <ul className="flex w-full flex-col gap-2">
          {items.map(item => <FileRow key={item.id} item={item} reduce={reduce} disabled={disabled} onRemove={remove} onRetry={onRetry} onOpen={onFileOpen} />)}
        </ul>
      )}
      {error && <p id={errorId} role="alert" className="px-1 text-xs leading-relaxed text-[#F08A62]">{error}</p>}
      <span className="sr-only" role="status" aria-live="polite">
        {uploading ? LABELS.uploading : allDone ? LABELS.complete : error ? LABELS.uploadError : items.length ? `${items.length} file${items.length === 1 ? '' : 's'} ${LABELS.ready}` : ''}
      </span>
    </div>
  );
}

export default FileDrop;
