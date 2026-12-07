'use client';
import { useEffect, useState } from 'react';
import { format, subMonths, startOfYear, startOfWeek, subWeeks } from 'date-fns';
import { ClipboardCopy, Download, FileText } from 'lucide-react';
import { exportPromoByProject, exportPromoByLP, exportSupporters, exportWeekly } from '@/actions/exports';
import { markdownToHtml } from '@/lib/markdown';
import { weekLabel } from '@/lib/constants';
import { useApp, copyRich, downloadText, errorMessage } from './ui';

const VARIANTS = [
  { id: 'project', label: 'Promo doc by project', fn: exportPromoByProject },
  { id: 'lp', label: 'By Leadership Principle', fn: exportPromoByLP },
  { id: 'supporters', label: 'Supporter list', fn: exportSupporters },
  { id: 'weekly', label: 'Weekly 1:1' },
];

const iso = (d) => format(d, 'yyyy-MM-dd');

/** Promo doc, LP view, supporter list and weekly 1:1 notes. Opens from Stats, using its date range. */
export default function ExportPanel({ initialFrom, initialTo }) {
  const app = useApp();
  const [variant, setVariant] = useState('project');
  const [from, setFrom] = useState(initialFrom || iso(subMonths(new Date(), 6)));
  const [to, setTo] = useState(initialTo || iso(new Date()));
  const [weeksBack, setWeeksBack] = useState(0);
  const [md, setMd] = useState('');
  const [view, setView] = useState('formatted');
  const weekStart = startOfWeek(subWeeks(new Date(), weeksBack), { weekStartsOn: 1 });

  useEffect(() => {
    let alive = true;
    const v = VARIANTS.find((x) => x.id === variant);
    const p = variant === 'weekly' ? exportWeekly(iso(weekStart)) : v.fn(from, to);
    p.then((m) => alive && setMd(m)).catch((e) => alive && setMd(`Error: ${errorMessage(e)}`));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, from, to, weeksBack, app.version]);

  const preset = (f, t = new Date()) => {
    setFrom(iso(f));
    setTo(iso(t));
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <p className="muted small">Built from templates on this machine. Nothing is sent anywhere.</p>

      <div className="row">
        {VARIANTS.map((v) => (
          <button key={v.id} className="chip chip-toggle" aria-pressed={variant === v.id} onClick={() => setVariant(v.id)}>
            {v.label}
          </button>
        ))}
      </div>

      <div className="panel row">
        {variant === 'weekly' ? (
          <>
            <label className="field" style={{ minWidth: 260 }}>
              <span>Week</span>
              <select className="select" value={weeksBack} onChange={(e) => setWeeksBack(Number(e.target.value))}>
                {Array.from({ length: 12 }).map((_, i) => (
                  <option key={i} value={i}>
                    {weekLabel(startOfWeek(subWeeks(new Date(), i), { weekStartsOn: 1 }))}
                    {i === 0 ? ' (this week)' : ''}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <>
            <label className="field">
              <span>From</span>
              <input className="input" type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
            </label>
            <label className="field">
              <span>To</span>
              <input className="input" type="date" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
            </label>
            <div className="row" style={{ alignSelf: 'flex-end' }}>
              <button className="btn btn-sm btn-ghost" onClick={() => preset(subMonths(new Date(), 6))}>
                Last 6 months
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => preset(subMonths(new Date(), 12))}>
                Last 12 months
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => preset(startOfYear(new Date()))}>
                This year
              </button>
            </div>
          </>
        )}
        <span className="spacer" />
        <div className="row" style={{ alignSelf: 'flex-end' }}>
          <button
            className="btn btn-primary"
            onClick={async () => {
              await copyRich(md, markdownToHtml(md));
              app.toast('Copied as formatted text. Paste into Word or the wiki.');
            }}
          >
            <ClipboardCopy size={15} /> Copy formatted
          </button>
          <button
            className="btn"
            onClick={async () => {
              await navigator.clipboard.writeText(md);
              app.toast('Markdown copied');
            }}
          >
            <FileText size={15} /> Copy Markdown
          </button>
          <button className="btn" onClick={() => downloadText(`${variant === 'weekly' ? `1-1-${iso(weekStart)}` : `promo-${variant}-${from}-to-${to}`}.md`, md)}>
            <Download size={15} /> .md
          </button>
        </div>
      </div>

      <div className="row">
        {['formatted', 'markdown'].map((v) => (
          <button key={v} className="chip chip-toggle" aria-pressed={view === v} onClick={() => setView(v)}>
            {v === 'formatted' ? 'Preview' : 'Markdown'}
          </button>
        ))}
      </div>
      {view === 'markdown' ? (
        <pre className="md-preview">{md}</pre>
      ) : (
        <article className="panel md-rendered" style={{ maxHeight: '65vh', overflow: 'auto' }} dangerouslySetInnerHTML={{ __html: markdownToHtml(md) }} />
      )}
    </div>
  );
}
