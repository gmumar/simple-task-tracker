'use client';
import { useState } from 'react';
import { format } from 'date-fns';
import { getGapView, getWritingLog } from '@/actions/insights';
import { ARTIFACT_TYPE_LABELS, toDate } from '@/lib/constants';
import { useData } from './ui';
import GapGrid from './GapGrid';

function WritingLog() {
  const { data } = useData(() => getWritingLog(4));
  const [role, setRole] = useState('');
  if (!data) return <div className="faint">Loading…</div>;
  const rows = data.artifacts.filter((a) => !role || a.my_role === role);
  return (
    <>
      <table className="table" style={{ marginBottom: 12 }}>
        <thead>
          <tr>
            <th />
            {data.quarters.map((q) => (
              <th key={q} className="num">
                {q.replace('-', ' ')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {['author', 'reviewer'].map((r) => (
            <tr key={r}>
              <th>{r === 'author' ? 'Authored' : 'Reviewed'}</th>
              {data.quarters.map((q) => (
                <td key={q} className="num">
                  {data.counts[r][q] || <span className="faint">0</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row" style={{ marginBottom: 8 }}>
        {[
          ['', 'All'],
          ['author', 'Authored'],
          ['reviewer', 'Reviewed'],
        ].map(([v, l]) => (
          <button key={l} className="chip chip-toggle" aria-pressed={role === v} onClick={() => setRole(v)}>
            {l}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="faint small">Add design docs, 6-pagers, COEs or wiki pages as artifacts on entries or projects.</div>
      ) : (
        <ul className="list">
          {rows.map((a) => (
            <li key={a.id}>
              <span className="chip">{ARTIFACT_TYPE_LABELS[a.type]}</span>
              <span style={{ flex: 1 }}>
                {a.url ? (
                  <a href={a.url} target="_blank" rel="noreferrer">
                    {a.title}
                  </a>
                ) : (
                  a.title
                )}
                <span className="faint small"> · {a.my_role}{a.project_name && ` · ${a.project_name}`}</span>
              </span>
              <span className="faint small">{a.date ? format(toDate(a.date), 'MMM d, yyyy') : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** L6 and Leadership Principle coverage by quarter, plus the writing log. Opens from Stats. */
export default function Coverage() {
  const { data: gap } = useData(() => getGapView(4));
  if (!gap) return <div className="faint">Loading…</div>;
  return (
    <div className="stack" style={{ gap: 16 }}>
      <p className="muted small">Red cells are gaps. Click a cell to see its tasks.</p>
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="panel">
          <h2 className="panel-title">L6 dimensions</h2>
          <GapGrid rows={gap.l6} quarters={gap.quarters} current={gap.current} caption="L6 dimension" />
        </section>
        <section className="panel">
          <h2 className="panel-title">Leadership Principles · ★ differentiators first</h2>
          <GapGrid rows={gap.lp} quarters={gap.quarters} current={gap.current} caption="Leadership Principle" />
        </section>
      </div>
      <section className="panel">
        <h2 className="panel-title">Writing log · docs you wrote or reviewed</h2>
        <WritingLog />
      </section>
    </div>
  );
}
