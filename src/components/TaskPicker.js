'use client';
import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { searchTasks } from '@/actions/tasks';
import { StatusBadge } from './ui';

/** Search-as-you-type picker over entries. */
export default function TaskPicker({ onPick, autoFocus = false, placeholder = 'Search entries…' }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [sel, setSel] = useState(0);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      searchTasks(q, 12).then((r) => alive && (setResults(r), setSel(0)));
    }, 120);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <input
        className="input"
        value={q}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label="Search entries"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSel((s) => Math.min(s + 1, results.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSel((s) => Math.max(s - 1, 0));
          } else if (e.key === 'Enter' && results[sel]) {
            e.preventDefault();
            onPick(results[sel]);
          }
        }}
      />
      <ul className="list" role="listbox" style={{ maxHeight: 260, overflow: 'auto' }}>
        {results.map((t, i) => (
          <li key={t.id} role="option" aria-selected={i === sel} style={i === sel ? { background: 'var(--accent-soft)', borderRadius: 6 } : undefined}>
            <StatusBadge status={t.status} showLabel={false} />
            <button type="button" className="link-btn" style={{ flex: 1, minWidth: 0 }} onClick={() => onPick(t)}>
              {t.title}
            </button>
            {t.project_name && <span className="chip chip-project">{t.project_name}</span>}
            <span className="faint small">{format(new Date(t.closed_date || t.created_at), 'MMM d')}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
