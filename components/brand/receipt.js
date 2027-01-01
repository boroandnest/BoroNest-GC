'use client';

// A printed-receipt view for B&N estimates and quotes, with the Boro&Nest
// wordmark in the header. Adapted from a receipt-checkout component: the
// paper feeds out of a "printer" on mount, and the action button stamps the
// receipt when onAction resolves.
//
// Lines take either `amount` (integer cents) or `display` (a ready string such
// as "$20,000–$28,000" or "Requested"). Summary rows and the total work the
// same way, so a range estimate and an exact quote both fit.
import { useRef, useState } from 'react';
import Wordmark from '@/components/brand/wordmark';

function money(cents) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format((cents || 0) / 100);
}
function shown(row) {
  if (row.display != null) return row.display;
  if (row.amount != null) return money(row.amount);
  return '';
}

export default function Receipt({
  items = [],
  summary = [],
  total,
  reference = '',
  refLabel = 'REF.',
  kicker = 'your estimate',
  metaRight = 'ESTIMATE',
  actionLabel,
  onAction,
  actionHref,
  stampLabel = 'SAVED',
  successMessage = 'Saved. We will be in touch within 2 business hours.',
  footer,
  disclaimer,
  secondaryLabel,
  secondaryHref,
  onSecondary,
  className = '',
  style
}) {
  const [status, setStatus] = useState('idle');
  const [print, setPrint] = useState(0);
  const busy = useRef(false);

  async function act() {
    if (busy.current || !onAction) return;
    busy.current = true;
    setStatus('working');
    try {
      await onAction();
      setStatus('done');
    } catch {
      busy.current = false;
      setStatus('error');
    }
  }

  return (
    <section className={`bn-receipt ${className}`} style={style} aria-label="Boro & Nest receipt">
      <style>{styles}</style>
      <div className="bn-printer" aria-hidden="true"><div className="bn-slot" /><span className="bn-light" /></div>
      <div className="bn-feed">
        <article key={print} className="bn-paper">
          <header className="bn-heading">
            <Wordmark as="h2" className="bn-mark" />
            <p className="bn-sub">GC &amp; home improvement · NYC · DCWP #2128370</p>
            <p className="bn-script">{kicker}</p>
          </header>
          <div className="bn-meta"><span>{reference ? `${refLabel} ${reference}` : 'QUOTE PREVIEW'}</span><span>{metaRight}</span></div>
          <div className="bn-columns" aria-hidden="true"><span>ITEM</span><span>AMOUNT</span></div>
          <ul className="bn-items">
            {items.map((item, index) => (
              <li key={`${item.id || item.name}-${index}`}>
                <span className="bn-index">{String(index + 1).padStart(2, '0')}</span>
                <div className="bn-product">
                  <span>{item.name}</span>
                  {(item.description || item.quantity > 1) && (
                    <small>{[item.description, item.quantity > 1 ? `QTY ${item.quantity}` : null].filter(Boolean).join(' · ')}</small>
                  )}
                </div>
                <span className="bn-price">{shown(item)}</span>
              </li>
            ))}
          </ul>
          {(summary.length > 0 || total) && (
            <dl className="bn-summary">
              {summary.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{shown(row)}</dd></div>)}
              {total && <div className="bn-total"><dt>{total.label || 'Total'}</dt><dd>{shown(total)}</dd></div>}
            </dl>
          )}
          {actionLabel && status !== 'done' && (
            actionHref
              ? <a className="bn-pay" href={actionHref}>{actionLabel}</a>
              : <button type="button" className="bn-pay" onClick={act} disabled={status === 'working'} aria-busy={status === 'working'}>
                  {status === 'working' ? 'Working…' : status === 'error' ? 'Try again' : actionLabel}
                </button>
          )}
          <div className="bn-status" role="status" aria-atomic="true">
            {status === 'done' && <><strong className="bn-stamp">{stampLabel}</strong><span>{successMessage}</span></>}
            {status === 'error' && 'That didn’t go through. Please try again.'}
          </div>
          {secondaryLabel && status !== 'done' && (
            secondaryHref
              ? <a className="bn-second" href={secondaryHref}>{secondaryLabel}</a>
              : <button type="button" className="bn-second" onClick={onSecondary}>{secondaryLabel}</button>
          )}
          {disclaimer && <p className="bn-disclaimer" role="note">{disclaimer}</p>}
          {footer && <p className="bn-foot">{footer}</p>}
        </article>
      </div>
      <button type="button" className="bn-reprint print:hidden" disabled={status === 'working'} onClick={() => setPrint(v => v + 1)}>
        <span aria-hidden="true">↻</span> Replay print
      </button>
    </section>
  );
}

const styles = `
.bn-receipt{--bn-ink:#12322C;--bn-brick:#D9552F;width:min(100%,480px);position:relative;isolation:isolate;color:#242225;font-family:'Courier New',monospace;font-weight:600;-webkit-font-smoothing:antialiased}
.bn-receipt *{box-sizing:border-box}
.bn-printer{height:80px;position:relative;z-index:3;border-radius:15px;border:1px solid #c5c3c6;background:linear-gradient(180deg,#efedf0 0%,#a09fa1 5%,#f2f1f1 12%,#c9c8ca 26%,#99999d 56%,#b4b3b6 90%,#8d8b8e 100%);box-shadow:0 3px 3px #0005,0 16px 27px #09020d40,inset 0 0 0 5px #ffffff38,inset 0 1px 2px 2px #fff9}
.bn-slot{position:absolute;left:8%;right:8%;top:38px;height:7px;border-radius:8px;background:#17151a;box-shadow:0 -2px 2px #0005,0 2px 1px #fff9,inset 0 2px 2px #000}
.bn-light{position:absolute;width:4px;height:4px;right:5%;top:40px;border-radius:50%;background:#c9e6bb;box-shadow:0 0 5px #d8f8c3}
.bn-feed{position:relative;z-index:4;margin:-37px auto 0;width:80%;overflow:hidden;padding-bottom:18px;filter:drop-shadow(0 13px 10px #0e05184d);pointer-events:none}
.bn-paper{pointer-events:auto;background:linear-gradient(180deg,#a8a7a5 0,#e4e3df 9px,#fdfcf8 35px,#faf9f5 70%,#f0efeb 100%);padding:20px 22px 22px;clip-path:polygon(0 0,100% 0,100% calc(100% - 9px),98% 100%,95% calc(100% - 9px),92% 100%,89% calc(100% - 9px),86% 100%,83% calc(100% - 9px),80% 100%,77% calc(100% - 9px),74% 100%,71% calc(100% - 9px),68% 100%,65% calc(100% - 9px),62% 100%,59% calc(100% - 9px),56% 100%,53% calc(100% - 9px),50% 100%,47% calc(100% - 9px),44% 100%,41% calc(100% - 9px),38% 100%,35% calc(100% - 9px),32% 100%,29% calc(100% - 9px),26% 100%,23% calc(100% - 9px),20% 100%,17% calc(100% - 9px),14% 100%,11% calc(100% - 9px),8% 100%,5% calc(100% - 9px),2% 100%,0 calc(100% - 9px));animation:bn-feed 1600ms cubic-bezier(.77,0,.175,1) both}
@keyframes bn-feed{from{transform:translateY(calc(-100% + 15px))}to{transform:translateY(0)}}
.bn-heading{text-align:center;container-type:inline-size}
.bn-mark{margin:0;color:var(--bn-ink);font-weight:900;font-size:16cqi;line-height:1;letter-spacing:-.03em}
.bn-mark .amp{color:var(--bn-brick)!important}
.bn-sub{margin:6px 0 0;font-size:9.5px;letter-spacing:.8px;color:#77716f;text-transform:uppercase}
.bn-script{font:italic 28px/1.2 'Snell Roundhand','Brush Script MT',cursive;margin:4px 0 10px;color:var(--bn-ink)}
.bn-meta{display:flex;justify-content:space-between;gap:8px;border-block:2px dotted #777;padding:7px 0;font-size:11px;letter-spacing:.5px}
.bn-columns{display:flex;justify-content:space-between;font-size:11px;letter-spacing:.5px;color:#77716f;margin-top:12px}
.bn-items{list-style:none;padding:0;margin:4px 0 9px}
.bn-items li{display:flex;align-items:start;gap:10px;padding:7px 0}
.bn-index{font-size:10px;color:#77716f;padding-top:3px}
.bn-product{flex:1;min-width:0;font-size:13px;line-height:1.3}
.bn-product>span{display:block;overflow-wrap:anywhere}
.bn-product small{display:block;font-size:11px;letter-spacing:.5px;color:#77716f;margin-top:5px}
.bn-price{font-size:12px;padding-top:1px;white-space:nowrap;text-align:right}
.bn-summary{border-top:2px dotted #777;margin:0;padding:8px 0 10px;font-size:11px}
.bn-summary>div{display:flex;justify-content:space-between;gap:12px;margin:7px 0}
.bn-summary dd{margin:0;text-align:right}
.bn-summary .bn-total{font-weight:bold;font-size:19px;border-top:1px solid #b7b2ac;margin-top:14px;padding-top:15px;color:var(--bn-ink)}
.bn-pay{font-family:inherit;font-size:12px;display:block;text-align:center;width:100%;border:0;border-radius:5px;padding:15px 16px;color:#fffaf6;background:var(--bn-brick);cursor:pointer;text-decoration:none;transition:transform 140ms cubic-bezier(.23,1,.32,1),background 140ms ease}
.bn-pay:disabled{cursor:default}
.bn-pay[aria-busy=true]{opacity:.7}
.bn-pay:active:not(:disabled){transform:scale(.98)}
.bn-pay:focus-visible,.bn-reprint:focus-visible{outline:3px solid var(--bn-brick);outline-offset:4px}
.bn-status:empty{margin:0;min-height:0}
.bn-stamp{display:table;margin:0 auto 6px;padding:4px 10px 3px 13px;border:2px solid currentColor;border-radius:3px;color:var(--bn-brick);font:900 26px/1 Arial,sans-serif;letter-spacing:3px;transform:rotate(-4deg)}
.bn-status{font-size:11px;line-height:1.5;text-align:center;min-height:24px;margin:9px 0 10px;letter-spacing:.5px}
.bn-second{font-family:inherit;font-size:12px;display:block;text-align:center;width:100%;margin-top:8px;border:2px solid var(--bn-ink);border-radius:5px;padding:12px 16px;color:var(--bn-ink);background:transparent;cursor:pointer;text-decoration:none}
.bn-second:hover{background:rgba(18,50,44,.06)}
.bn-second:focus-visible{outline:3px solid var(--bn-brick);outline-offset:4px}
.bn-disclaimer{margin:12px 0 0;padding:8px 10px;border:1px dashed #9a948f;border-radius:4px;font-size:10px;line-height:1.5;color:#4f4a47;text-align:left}
.bn-foot{margin:8px 0 0;font-size:10px;line-height:1.5;color:#77716f;text-align:center}
.bn-reprint{display:block;margin:0 auto;border:0;background:transparent;color:var(--d-mist,#CFE0D8);font:10px 'Courier New',monospace;letter-spacing:1px;cursor:pointer;padding:9px 12px}
.bn-reprint span{font-size:16px;vertical-align:-1px;margin-right:5px}
.bn-reprint:disabled{opacity:.5;cursor:default}
@media(hover:hover) and (pointer:fine){.bn-pay:hover:not(:disabled){background:#b9441f}.bn-reprint:hover{color:white}}
@media(prefers-reduced-motion:reduce){.bn-paper{animation:none}.bn-pay{transition:none}}
@media print{.bn-printer,.bn-reprint,.bn-pay,.bn-second{display:none}.bn-feed{margin:0;width:100%;filter:none}.bn-paper{animation:none}}
@media(max-width:420px){.bn-feed{width:88%}.bn-paper{padding-inline:17px}.bn-product{font-size:12px}.bn-price{font-size:11px}}
`;
