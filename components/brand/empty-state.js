'use client';

// Empty states for lists that have nothing in them yet, in the console palette.
import { ArrowLeft, FileQuestion, FolderOpen, Inbox, LockKeyhole, PackageOpen, RotateCcw, SearchX, Receipt } from 'lucide-react';

const STATES = {
  inbox: { title: 'You’re all caught up', description: 'New requests and updates will appear here.', action: 'Refresh', icon: Inbox },
  search: { title: 'No results found', description: 'Try a different word or clear a filter.', action: 'Clear search', icon: SearchX },
  documents: { title: 'No documents yet', description: 'Upload the building’s requirements, the signed agreement, drawings or permits and they’ll show here.', action: 'Upload a document', icon: FolderOpen },
  quotes: { title: 'No quote requests yet', description: 'Requests from the price guide, with any floorplans and rendering requests, land here.', action: 'Open the price guide', icon: Receipt },
  error: { title: 'This page wandered off', description: 'The address may be wrong, or the page may have moved.', action: 'Go back', icon: FileQuestion },
  permissions: { title: 'Access required', description: 'Ask a B&N admin for access to this area.', action: 'Request access', icon: LockKeyhole },
  generic: { title: 'Nothing here yet', description: 'Create the first one to get started.', action: 'Create new', icon: PackageOpen }
};

export default function EmptyState({ type = 'generic', title, description, actionLabel, onAction, actionHref, className = '', compact = false }) {
  const s = STATES[type] || STATES.generic;
  const IconC = s.icon;
  const ActionIcon = type === 'error' ? ArrowLeft : type === 'inbox' ? RotateCcw : null;
  const label = actionLabel ?? s.action;
  const btn = 'mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--d-ivory)] px-3.5 text-[12px] font-semibold text-[#12322C] shadow-sm transition-[transform,background-color] hover:bg-white active:scale-[.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--d-brick)]';
  return (
    <section className={`flex w-full items-center justify-center rounded-2xl border border-dashed border-[var(--d-ivory)]/30 bg-[var(--d-forest-2)] px-6 text-center ${compact ? 'min-h-44 py-8' : 'min-h-72 py-12'} ${className}`}>
      <div className="max-w-xs">
        <span className="relative mx-auto grid size-12 place-items-center rounded-xl border border-[var(--d-hair)] bg-[var(--d-forest)] text-[var(--d-mist)]">
          <IconC className="size-5" strokeWidth={1.6} />
          <span className="absolute -bottom-1 -right-1 size-2.5 rounded-full border-2 border-[var(--d-forest-2)] bg-[var(--d-brick)]" />
        </span>
        <h2 className="mt-4 text-[15px] font-semibold tracking-[-.015em] text-[var(--d-ivory)]">{title ?? s.title}</h2>
        <p className="mx-auto mt-1.5 text-[12.5px] leading-5 text-[var(--d-mist)]">{description ?? s.description}</p>
        {label && (onAction || actionHref) && (actionHref
          ? <a href={actionHref} className={btn}>{ActionIcon && <ActionIcon className="size-3.5" />}{label}</a>
          : <button type="button" onClick={onAction} className={btn}>{ActionIcon && <ActionIcon className="size-3.5" />}{label}</button>)}
      </div>
    </section>
  );
}
