'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Circle, PlayCircle, CheckCircle2, Trophy, XCircle, Ban, X } from 'lucide-react';
import { STATUS_META, initials, isL6Plus } from '@/lib/constants';

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

/** Loads data from a server action and reloads after any mutation (app version bump). */
export function useData(fn, deps = []) {
  const app = useApp();
  const version = app?.version ?? 0;
  const [tick, setTick] = useState(0);
  const key = JSON.stringify([version, tick, ...deps]);
  const [state, setState] = useState({ key: null, data: null, error: null });
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  useEffect(() => {
    let alive = true;
    fnRef
      .current()
      .then((data) => alive && setState({ key, data, error: null }))
      .catch((error) => alive && setState({ key, data: null, error }));
    return () => {
      alive = false;
    };
  }, [key]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  // Keep showing the previous data while a reload is in flight.
  return { data: state.data, error: state.error, loading: state.key !== key, reload };
}

export const STATUS_ICONS = {
  open: Circle,
  'in-progress': PlayCircle,
  complete: CheckCircle2,
  win: Trophy,
  lose: XCircle,
  cancelled: Ban,
};

/** Status always shows an icon and a word, never colour alone. */
export function StatusBadge({ status, showLabel = true, size = 14 }) {
  const meta = STATUS_META[status] || { label: status, color: 'var(--text-2)' };
  const Icon = STATUS_ICONS[status] || Circle;
  return (
    <span className="status" style={{ '--s': meta.color }}>
      <Icon size={size} aria-hidden="true" />
      {showLabel ? meta.label : <span className="sr-only">{meta.label}</span>}
    </span>
  );
}

export function Avatars({ people, max = 4 }) {
  if (!people?.length) return null;
  const shown = people.slice(0, max);
  return (
    <span className="row" style={{ gap: 0 }} aria-label={`Witnesses: ${people.map((p) => p.name).join(', ')}`}>
      {shown.map((p) => (
        <span key={p.id || p.person_id} className={`avatar ${isL6Plus(p.level) ? 'avatar-l6' : ''}`} title={`${p.name}${p.level ? ` (${p.level})` : ''}`}>
          {initials(p.name)}
        </span>
      ))}
      {people.length > max && <span className="avatar">+{people.length - max}</span>}
    </span>
  );
}

export function Dialog({ title, onClose, children, wide = false, labelledBy }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const prev = document.activeElement;
    const first = ref.current?.querySelector('input, textarea, select, button:not([data-close])');
    first?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      prev?.focus?.();
    };
  }, []);
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`dialog ${wide ? 'dialog-wide' : ''}`} role="dialog" aria-modal="true" aria-label={labelledBy ? undefined : title} aria-labelledby={labelledBy} data-overlay>
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 style={{ flex: 1 }}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close" data-close>
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children, full = false }) {
  return (
    <label className={`field ${full ? 'full' : ''}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Kbd({ children }) {
  return <kbd className="kbd">{children}</kbd>;
}

/** True when a keystroke should not trigger shortcuts. */
export function isTypingTarget(el) {
  return !!el?.closest?.('input, textarea, select, [contenteditable="true"]');
}

export function overlayOpen() {
  return !!document.querySelector('[data-overlay]');
}

export function errorMessage(e) {
  const m = String(e?.message || e || 'Something went wrong');
  return m.replace(/^Error: /, '');
}

/** Copies Markdown as both rich text and plain text, so it pastes formatted into Word or a wiki. */
export async function copyRich(markdown, html) {
  if (html && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([markdown], { type: 'text/plain' }),
        }),
      ]);
      return;
    } catch {}
  }
  await navigator.clipboard.writeText(markdown);
}

export function downloadText(filename, text, type = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
