import { createPortal } from 'react-dom';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { FRACTION_META, type Fraction } from '../data/index.ts';
import { Icon, type IconName } from './Icon.tsx';
import { t } from '../lib/i18n.ts';

export function binStyle(f: Fraction): CSSProperties {
  const m = FRACTION_META[f] ?? FRACTION_META['Non Riciclabile'];
  return { ['--c' as string]: m.color, ['--ink' as string]: m.ink } as CSSProperties;
}

export function Bin({ f, size, soft, label }: { f: Fraction; size?: 'lg'; soft?: boolean; label?: 'short' | 'full' }) {
  const m = FRACTION_META[f] ?? FRACTION_META['Non Riciclabile'];
  return (
    <span className={`bin ${size ?? ''} ${soft ? 'soft' : ''}`} style={binStyle(f)}>
      <span className="dot" aria-hidden="true">{m.glyph}</span>
      {label === 'short' ? t(m.short) : t(f)}
    </span>
  );
}

export function Tile({ icon, color, size = 18 }: { icon: IconName; color: string; size?: number }) {
  return (
    <span className="tile" style={{ background: color }}>
      <Icon name={icon} size={size} />
    </span>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  // portale sul body: dentro viste animate (transform) un elemento fixed finirebbe sotto il contenuto
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" style={{ background: 'var(--fill)' }} onClick={onClose} aria-label={t('Chiudi')}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body
  );
}

// ---------------------------------------------------------------- toast

type ToastKind = 'info' | 'ok' | 'warn';
interface ToastItem { id: number; text: string; kind: ToastKind }
let push: ((t: ToastItem) => void) | null = null;
let seq = 0;

export function toast(text: string, kind: ToastKind = 'info') {
  push?.({ id: ++seq, text, kind });
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    push = (t) => {
      setItems((xs) => [...xs.slice(-2), t]);
      window.setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== t.id)), 3600);
    };
    return () => {
      push = null;
    };
  }, []);
  const look: Record<ToastKind, [IconName, string]> = {
    info: ['info', 'var(--blue)'],
    ok: ['check', 'var(--green)'],
    warn: ['info', 'var(--orange)']
  };
  return (
    <div className="toasts" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="toast">
          <Tile icon={look[t.kind][0]} color={look[t.kind][1]} size={15} />
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
    />
  );
}
