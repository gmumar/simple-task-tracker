'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { getGapEntries } from '@/actions/insights';
import { useApp, Dialog, StatusBadge } from './ui';

function level(n) {
  if (!n) return 0;
  if (n === 1) return 1;
  if (n <= 3) return 2;
  return 3;
}

function CellEntries({ cell, onClose }) {
  const app = useApp();
  const [data, setData] = useState(null);
  useEffect(() => {
    getGapEntries(cell.key, cell.quarter).then(setData);
  }, [cell.key, cell.quarter]);
  return (
    <Dialog title={`${cell.label} · ${cell.quarter.replace('-', ' ')}`} onClose={onClose}>
      {!data ? (
        <div className="faint">Loading…</div>
      ) : data.tasks.length + data.projects.length === 0 ? (
        <div className="empty">
          No evidence yet. Tag an entry with <strong>{cell.label}</strong> to fill this gap.
        </div>
      ) : (
        <ul className="list">
          {data.projects.map((p) => (
            <li key={p.id}>
              <span className="chip chip-project">Project</span>
              <Link href={`/projects/${p.id}`} onClick={onClose} style={{ flex: 1 }}>
                {p.name}
              </Link>
            </li>
          ))}
          {data.tasks.map((t) => (
            <li key={t.id}>
              <StatusBadge status={t.status} showLabel={false} />
              <button
                className="link-btn"
                style={{ flex: 1 }}
                onClick={() => {
                  onClose();
                  app.openTask(t.id);
                }}
              >
                {t.title}
              </button>
              <span className="faint small">{format(new Date(t.closed_date || t.created_at), 'MMM d')}</span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

/** rows: [{ key, label, diff, counts: { '2026-Q4': n } }] */
export default function GapGrid({ rows, quarters, current, caption }) {
  const [cell, setCell] = useState(null);
  return (
    <>
      <table className="gap-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" style={{ textAlign: 'left' }}>
              {caption}
            </th>
            {quarters.map((q) => (
              <th key={q} scope="col" className={q === current ? 'current' : ''}>
                {q.replace('-', ' ')}
                {q === current ? ' (now)' : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">
                {r.label}
                {r.diff && (
                  <span className="diff-mark" title="Differentiator LP" aria-label="differentiator">
                    ★
                  </span>
                )}
              </th>
              {quarters.map((q) => {
                const n = r.counts[q] || 0;
                return (
                  <td key={q}>
                    <button
                      className="gap-cell"
                      data-level={level(n)}
                      onClick={() => setCell({ key: r.key, label: r.label, quarter: q })}
                      aria-label={`${r.label}, ${q}: ${n === 0 ? 'no evidence' : `${n} entries`}`}
                    >
                      {n === 0 ? '—' : n}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {cell && <CellEntries cell={cell} onClose={() => setCell(null)} />}
    </>
  );
}
