'use client';
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Icon } from './icons';
import styles from './Tracker.module.css';

/**
 * A popup in the same style as the task popup. Used for every drill-down
 * (supporters, coverage, needs attention, inbox, export) so nothing feels
 * like a different app. Esc closes only the top-most popup.
 */
export default function Sheet({ title, icon, kicker, kickerColor, actions, onClose, width = 560, children }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      const overlays = document.querySelectorAll('[data-overlay]');
      if (overlays[overlays.length - 1] !== ref.current) return;
      e.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className={styles.modalOverlay} ref={ref} data-overlay onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`${styles.modalContent} ${styles.modalScroll}`} style={{ maxWidth: width }} role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.modalHeader} style={{ marginBottom: '1.5rem' }}>
          <div>
            {kicker && (
              <div className={styles.sheetKicker} style={kickerColor ? { color: kickerColor } : undefined}>
                {kicker}
              </div>
            )}
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {icon && <Icon name={icon} size={20} style={{ verticalAlign: 0, color: kickerColor }} />}
              {title}
            </h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            {actions}
            <button type="button" onClick={onClose} className={styles.closeBtn} aria-label="Close">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className={`${styles.sheetBody} l6`}>{children}</div>
      </div>
    </div>
  );
}
