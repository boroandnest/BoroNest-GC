'use client';

// "Create new" button that morphs into a grid of things to create.
// Adapted from motion-create-button to plain JS and framer-motion, with the
// theme variables it expects set from the B&N palette. `items` are
// { label, icon (lucide component), href?, onClick? }.
import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';

const VARS = {
  '--layer': 'var(--d-forest-2, #1A3F37)',
  '--foreground': 'var(--d-ivory, #F5F1E9)',
  '--foreground-feint': 'var(--d-sage, #8FBCA9)',
  '--border': 'rgba(245,241,233,.28)',
  '--accent': 'var(--d-brick, #D9552F)',
  '--accent-light': 'rgba(217,85,47,.16)',
  '--font-mono': 'var(--font-plex-mono, ui-monospace, monospace)'
};

const hoverSpring = { type: 'spring', stiffness: 500, damping: 35 };
const corner = { position: 'absolute', width: 10, height: 10, borderColor: 'var(--accent)', borderStyle: 'solid', borderWidth: 1.5, pointerEvents: 'none', zIndex: 1 };
const kicker = { fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', fontWeight: 560 };

function CloseIcon() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M10.546 1.354L1.354 10.546" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
      <path d="M10.546 10.546L1.354 1.354" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
    </svg>
  );
}

function Corners() {
  return (
    <>
      <span style={{ ...corner, top: -1, left: -1, borderRightWidth: 0, borderBottomWidth: 0 }} />
      <span style={{ ...corner, top: -1, right: -1, borderLeftWidth: 0, borderBottomWidth: 0 }} />
      <span style={{ ...corner, bottom: -1, left: -1, borderRightWidth: 0, borderTopWidth: 0 }} />
      <span style={{ ...corner, bottom: -1, right: -1, borderLeftWidth: 0, borderTopWidth: 0 }} />
    </>
  );
}

function Cell({ item, index, cols, rows, onPick }) {
  const [hovered, setHovered] = useState(false);
  const col = index % cols; const row = Math.floor(index / cols);
  const dotted = '1px dotted var(--border)';
  const IconC = item.icon;
  const style = {
    position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.55rem',
    padding: '1.1rem 0.5rem', background: 'var(--layer)', color: 'var(--foreground-feint)', cursor: 'pointer', textDecoration: 'none',
    borderTop: 'none', borderLeft: 'none', borderRight: col < cols - 1 ? dotted : 'none', borderBottom: row < rows - 1 ? dotted : 'none'
  };
  const inner = (
    <>
      <motion.span style={{ position: 'absolute', inset: 0, background: 'var(--accent-light)', pointerEvents: 'none' }} initial={false} animate={{ opacity: hovered ? 1 : 0 }} transition={hoverSpring} />
      <span style={{ position: 'relative', display: 'flex', color: hovered ? 'var(--foreground)' : 'var(--foreground-feint)' }}>{IconC && <IconC size={22} strokeWidth={1.6} />}</span>
      <span style={{ position: 'relative', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--foreground)', lineHeight: 1.2, letterSpacing: '0.1em', textTransform: 'uppercase', textAlign: 'center' }}>{item.label}</span>
    </>
  );
  const common = {
    style,
    onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false), onFocus: () => setHovered(true), onBlur: () => setHovered(false)
  };
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.05 + 0.1 }} style={{ display: 'flex' }}>
      {item.href
        ? <Link href={item.href} {...common} onClick={onPick} className="w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--d-brick)]">{inner}</Link>
        : <button type="button" {...common} onClick={() => { item.onClick?.(); onPick(); }} className="w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--d-brick)]">{inner}</button>}
    </motion.div>
  );
}

export default function CreateMenu({ items = [], label = 'Create new', cols = 3, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const rows = Math.ceil(items.length / cols);
  return (
    <MotionConfig transition={{ type: 'spring', stiffness: 240, damping: 23 }}>
      <div style={{ ...VARS, position: 'relative', display: 'inline-flex', minHeight: 44, minWidth: 170, justifyContent: align === 'right' ? 'flex-end' : 'flex-start' }}>
        {!open && (
          <motion.button
            type="button" layoutId="bn-create-wrapper" onClick={() => setOpen(true)} aria-expanded={false} aria-haspopup="menu"
            className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--d-brick)]"
            style={{
              position: 'relative', display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--layer)', color: 'var(--foreground)', padding: '0.7rem 1.1rem', border: '1px solid var(--border)', cursor: 'pointer', clipPath: 'inset(0)',
              backgroundImage: 'repeating-linear-gradient(119deg, rgba(245,241,233,.06) 0, rgba(245,241,233,.06) 1px, transparent 1px, transparent 5px)'
            }}
          >
            <Corners />
            <motion.span layoutId="bn-create-text" style={kicker}>{label}</motion.span>
            <motion.span layoutId="bn-create-icon" style={{ display: 'flex', rotate: 45, color: 'var(--accent)', fontSize: '0.625rem' }}><CloseIcon /></motion.span>
          </motion.button>
        )}
        <AnimatePresence mode="popLayout">
          {open && (
            <motion.div
              key="panel" layoutId="bn-create-wrapper" role="menu"
              style={{ position: 'absolute', top: 0, [align === 'right' ? 'right' : 'left']: 0, background: 'var(--layer)', border: '1px dotted var(--border)', width: 'min(24rem, 90vw)', color: 'var(--foreground)', overflow: 'hidden', boxShadow: '0 16px 48px rgba(0,0,0,.45)', zIndex: 40 }}
              initial={{ clipPath: 'inset(0)' }} animate={{ clipPath: 'inset(0)' }} exit={{ clipPath: 'inset(0)' }}
              onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}
            >
              <Corners />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.875rem 1.1rem', borderBottom: '1px dotted var(--border)' }}>
                <motion.span layoutId="bn-create-text" style={{ ...kicker, color: 'var(--foreground-feint)' }}>{label}</motion.span>
                <motion.button type="button" layoutId="bn-create-icon" aria-label="Close" onClick={() => setOpen(false)}
                  style={{ display: 'flex', cursor: 'pointer', padding: '0.5rem', margin: '-0.5rem', color: 'var(--foreground)', fontSize: '0.625rem', background: 'transparent', border: 0 }}
                  initial={{ rotate: 45 }} animate={{ rotate: 0 }} exit={{ rotate: 45 }}>
                  <CloseIcon />
                </motion.button>
              </div>
              <motion.div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, overflow: 'hidden' }}
                initial={{ opacity: 0, y: 40, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 40, scale: 0.9 }}>
                {items.map((item, i) => <Cell key={item.label} item={item} index={i} cols={cols} rows={rows} onPick={() => setOpen(false)} />)}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
