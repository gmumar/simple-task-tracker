'use client';
import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Play, ExternalLink, Check, Link2, X, Undo2, Settings2 } from 'lucide-react';
import { listCollectors, saveCollectorConfig, runCollector, listInbox, acceptInboxItem, attachInboxItem, dismissInboxItem, restoreInboxItem } from '@/actions/inbox';
import { useApp, useData, Dialog, Field, Kbd, isTypingTarget, overlayOpen, errorMessage } from './ui';
import TaskPicker from './TaskPicker';

function CollectorCard({ c }) {
  const app = useApp();
  const [config, setConfig] = useState(c.config);
  const [showConfig, setShowConfig] = useState(false);
  const [running, setRunning] = useState(false);
  return (
    <div className="panel" style={{ padding: 12 }}>
      <div className="row">
        <strong style={{ flex: 1 }}>
          {c.label} {c.private && <span className="chip">private</span>}
        </strong>
        {c.configFields.length > 0 && (
          <button className="icon-btn" aria-label={`Configure ${c.label}`} aria-expanded={showConfig} onClick={() => setShowConfig((s) => !s)}>
            <Settings2 size={15} />
          </button>
        )}
        <button
          className="btn btn-sm"
          disabled={running || !!c.error}
          onClick={async () => {
            setRunning(true);
            try {
              const r = await runCollector(c.id);
              app.toast(`${c.label}: ${r.added} new, ${r.skipped} already in the inbox`);
              app.refresh();
            } catch (e) {
              app.toast(errorMessage(e), { tone: 'error', duration: 8000 });
            } finally {
              setRunning(false);
            }
          }}
        >
          <Play size={13} /> {running ? 'Running…' : 'Run'}
        </button>
      </div>
      <div className="faint small">{c.error ? `Failed to load: ${c.error}` : c.lastRun ? `Last run ${format(new Date(c.lastRun), 'MMM d, h:mm a')}` : 'Never run'}</div>
      {showConfig && (
        <form
          className="stack"
          style={{ gap: 8, marginTop: 10 }}
          onSubmit={async (e) => {
            e.preventDefault();
            await saveCollectorConfig(c.id, config);
            app.toast('Saved');
            setShowConfig(false);
            app.refresh();
          }}
        >
          {c.configFields.map((f) => (
            <Field key={f.key} label={f.label}>
              {f.multiline ? (
                <textarea className="textarea" value={config[f.key] || ''} placeholder={f.placeholder} onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })} />
              ) : (
                <input className="input" value={config[f.key] || ''} placeholder={f.placeholder} onChange={(e) => setConfig({ ...config, [f.key]: e.target.value })} />
              )}
            </Field>
          ))}
          <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-end' }}>
            Save
          </button>
        </form>
      )}
    </div>
  );
}

/** Items your local collectors found. Opens from the Week page. */
export default function InboxPanel() {
  const app = useApp();
  const [state, setState] = useState('new');
  const { data: collectors } = useData(() => listCollectors());
  const { data: items } = useData(() => listInbox(state), [state]);
  const [sel, setSel] = useState(0);
  const [attaching, setAttaching] = useState(null);

  const list = items || [];
  const current = list[Math.min(sel, list.length - 1)];

  const act = async (fn, msg, opts) => {
    try {
      await fn();
      if (msg) app.toast(msg, opts);
      app.refresh();
    } catch (e) {
      app.toast(errorMessage(e), { tone: 'error' });
    }
  };
  const accept = (it) =>
    act(
      async () => {
        const r = await acceptInboxItem(it.id);
        app.toast('Added as a Complete task, on the week it happened', { action: { label: 'Open', onClick: () => app.openTask(r.taskId) } });
      },
      null
    );
  const dismiss = (it) => act(() => dismissInboxItem(it.id), 'Dismissed', { action: { label: 'Undo', onClick: () => restoreInboxItem(it.id).then(app.refresh) } });
  const restore = (it) => act(() => restoreInboxItem(it.id), 'Moved back to New');

  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target) || overlayOpen() || !current) return;
      const k = e.key;
      if (k === 'j' || k === 'ArrowDown') setSel((s) => Math.min(s + 1, list.length - 1));
      else if (k === 'k' || k === 'ArrowUp') setSel((s) => Math.max(s - 1, 0));
      else if (state === 'new' && k === 'a') accept(current);
      else if (state === 'new' && k === 't') setAttaching(current);
      else if (state === 'new' && k === 'd') dismiss(current);
      else if (state !== 'new' && k === 'u') restore(current);
      else if (k === 'o' && current.url) window.open(current.url, '_blank', 'noreferrer');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="stack" style={{ gap: 16 }}>
      <p className="muted small">
        Work your local collectors found (git commits, calendar, and so on). Add each one as a task, attach it to a task, or dismiss it. Nothing leaves this machine.
      </p>
      <details className="sources">
        <summary>Sources · run or set up collectors</summary>
        <div className="grid-3" style={{ marginTop: 10 }}>
          {(collectors || []).map((c) => (
            <CollectorCard key={c.id} c={c} />
          ))}
        </div>
      </details>

      <div className="row">
        {['new', 'accepted', 'dismissed'].map((s) => (
          <button key={s} className="chip chip-toggle" aria-pressed={state === s} onClick={() => (setState(s), setSel(0))}>
            {s[0].toUpperCase() + s.slice(1)}
          </button>
        ))}
        <span className="spacer" />
        <span className="faint small">
          {state === 'new' ? (
            <>
              <Kbd>j</Kbd>/<Kbd>k</Kbd> move · <Kbd>a</Kbd> add as task · <Kbd>t</Kbd> attach to task · <Kbd>d</Kbd> dismiss · <Kbd>o</Kbd> open link
            </>
          ) : (
            <>
              <Kbd>u</Kbd> move back to New
            </>
          )}
        </span>
      </div>

      {!items ? (
        <div className="faint">Loading…</div>
      ) : list.length === 0 ? (
        <div className="empty" style={{ padding: 32 }}>
          {state === 'new' ? 'All caught up. Open Sources to pull in recent work.' : `Nothing ${state}.`}
        </div>
      ) : (
        <div className="stack" style={{ gap: 6 }} role="listbox" aria-label="Inbox items">
          {list.map((it, i) => (
            <div key={it.id} className="inbox-item" role="option" aria-selected={i === sel} onClick={() => setSel(i)}>
              <span className="chip">{it.source}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{it.title}</div>
                <div className="faint small">
                  {it.occurred_at && format(new Date(it.occurred_at), 'MMM d, yyyy')}
                  {it.task_title && ` · linked to “${it.task_title}”`}
                </div>
              </div>
              {it.url && (
                <a className="icon-btn" href={it.url} target="_blank" rel="noreferrer" aria-label="Open link" onClick={(e) => e.stopPropagation()}>
                  <ExternalLink size={14} />
                </a>
              )}
              {state === 'new' ? (
                <>
                  <button className="btn btn-sm" onClick={() => accept(it)} title="Add as a task (a)">
                    <Check size={13} /> Add as task
                  </button>
                  <button className="btn btn-sm" onClick={() => setAttaching(it)} title="Attach to a task (t)">
                    <Link2 size={13} /> Attach
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => dismiss(it)} title="Dismiss (d)">
                    <X size={13} /> Dismiss
                  </button>
                </>
              ) : (
                <button className="btn btn-sm btn-ghost" onClick={() => restore(it)}>
                  <Undo2 size={13} /> Back to New
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {attaching && (
        <Dialog title="Attach to which task?" onClose={() => setAttaching(null)}>
          <p className="muted small" style={{ marginBottom: 8 }}>
            “{attaching.title}” becomes a link on the task you pick.
          </p>
          <TaskPicker
            autoFocus
            onPick={async (t) => {
              const it = attaching;
              setAttaching(null);
              await act(() => attachInboxItem(it.id, t.id), `Attached to “${t.title}”`);
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
