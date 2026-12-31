'use client';

// A document folder tile that fans its papers on hover. Adapted to plain JS,
// Tailwind 3 and the B&N palette (brick, forest, sand, sage, slate, ivory).
// Used for the document groups on a project (Building & Board, Drawings…).
import { motion } from 'framer-motion';

const SIZES = {
  sm: { box: 96, radius: 24, tabL: [36, 12], tabR: [8, 12], bridge: 8, flap: 36, papersX: 20, papersTop: 8, offset: 4, paperH: 64, pad: 10, label: 'bottom-2 left-2 text-[9px] py-0.5 px-1.5', hoverY: -3, hoverBackY: -4 },
  md: { box: 128, radius: 32, tabL: [48, 16], tabR: [10, 16], bridge: 10, flap: 48, papersX: 24, papersTop: 12, offset: 6, paperH: 96, pad: 12, label: 'bottom-3 left-3 text-[10px] py-0.5 px-1.5', hoverY: -3, hoverBackY: -5 },
  lg: { box: 160, radius: 40, tabL: [64, 22], tabR: [13, 22], bridge: 13, flap: 64, papersX: 32, papersTop: 16, offset: 8, paperH: 120, pad: 16, label: 'bottom-4 left-4 text-xs py-1 px-2', hoverY: -4, hoverBackY: -6 }
};

const COLORS = {
  brick: { from: '#E46A44', to: '#C9481F', flap: 'rgba(255,190,165,.45)', back: 'rgba(255,226,214,.7)', front: '#FFF5F0', line: 'rgba(217,85,47,.35)', label: 'rgba(80,20,5,.28)' },
  forest: { from: '#2B5A50', to: '#1A3F37', flap: 'rgba(143,188,169,.35)', back: 'rgba(207,224,216,.55)', front: '#F2F7F4', line: 'rgba(18,50,44,.3)', label: 'rgba(255,255,255,.12)' },
  sand: { from: '#E3C48D', to: '#C9A465', flap: 'rgba(255,240,210,.5)', back: 'rgba(255,246,226,.7)', front: '#FFFBF2', line: 'rgba(150,110,40,.35)', label: 'rgba(90,60,10,.25)' },
  sage: { from: '#9DC7B5', to: '#6FA28C', flap: 'rgba(225,242,234,.5)', back: 'rgba(236,246,241,.7)', front: '#F7FBF9', line: 'rgba(40,90,70,.3)', label: 'rgba(20,60,45,.25)' },
  slate: { from: '#5E6B73', to: '#424C52', flap: 'rgba(200,210,216,.35)', back: 'rgba(220,226,230,.6)', front: '#F4F6F7', line: 'rgba(60,70,76,.3)', label: 'rgba(255,255,255,.12)' },
  ivory: { from: '#F5F1E9', to: '#DDD6C7', flap: 'rgba(255,255,255,.5)', back: 'rgba(255,255,255,.7)', front: '#FFFFFF', line: 'rgba(18,50,44,.25)', label: 'rgba(18,50,44,.18)' }
};

const spring = { type: 'spring', stiffness: 300, damping: 22 };

export default function Folder({ color = 'forest', size = 'md', label, count, className = '', onClick, title }) {
  const c = COLORS[color] || COLORS.forest;
  const s = SIZES[size] || SIZES.md;
  const Tag = onClick ? motion.button : motion.div;
  const flapBg = { background: c.flap, backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' };
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      aria-label={title || label || 'Folder'}
      onClick={onClick}
      initial="rest" whileHover="hover" whileFocus="hover" animate="rest" variants={{ rest: {}, hover: {} }}
      className={`relative shrink-0 cursor-pointer overflow-hidden border-t-2 border-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--d-brick)] ${className}`}
      style={{ width: s.box, height: s.box, borderRadius: s.radius, background: `linear-gradient(to bottom, ${c.from}, ${c.to})` }}
    >
      {/* Front flap */}
      <div className="absolute inset-x-0 bottom-0 z-20">
        <div className="flex items-end">
          <div style={{ ...flapBg, width: s.tabL[0], height: s.tabL[1], borderTopLeftRadius: 10 }} />
          <div style={{ ...flapBg, width: s.tabR[0], height: s.tabR[1], borderTopRightRadius: s.radius }} />
          <div style={{ width: s.bridge, height: s.bridge, background: c.flap, WebkitMaskImage: 'radial-gradient(200% 200% at 100% 0%, transparent 50%, black 50%)', maskImage: 'radial-gradient(200% 200% at 100% 0%, transparent 50%, black 50%)' }} />
        </div>
        <div style={{ ...flapBg, height: s.flap, borderTopRightRadius: 12 }} />
      </div>

      {/* Papers */}
      <div className="absolute z-10" style={{ left: s.papersX, right: s.papersX, top: s.papersTop }}>
        {[4, -4].map(r => (
          <motion.div key={r} variants={{ rest: { rotate: r, y: 0, transition: spring }, hover: { rotate: r * 1.5, y: s.hoverBackY, transition: spring } }}
            style={{ originY: 1, top: s.offset, height: s.paperH, background: c.back }} className="absolute inset-x-0 rounded-2xl" />
        ))}
        <motion.div variants={{ rest: { y: 0, transition: spring }, hover: { y: s.hoverY, transition: spring } }}
          style={{ height: s.paperH, background: c.front }} className="absolute inset-x-0 top-0 rounded-xl border-t border-black/5">
          <div className="space-y-1" style={{ padding: `${s.pad}px ${s.pad}px 0` }}>
            {['75%', '50%', '66%'].map(w => <div key={w} className="h-1 rounded-full" style={{ width: w, background: c.line }} />)}
          </div>
        </motion.div>
      </div>

      {label && (
        <div className={`absolute z-20 max-w-[85%] truncate rounded-full ${s.label}`} style={{ background: c.label }}>
          <span className="font-semibold text-white">{label}{count != null ? ` · ${count}` : ''}</span>
        </div>
      )}
    </Tag>
  );
}
