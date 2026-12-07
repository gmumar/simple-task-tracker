'use client';
import { useState } from 'react';
import { addDays, format } from 'date-fns';
import { Plus, Trash2, ExternalLink, RefreshCw, Pencil } from 'lucide-react';
import {
  formatImpact,
  ARTIFACT_TYPES,
  ARTIFACT_TYPE_LABELS,
  WITNESS_ROLES,
  LEVELS,
  RELATIONSHIPS,
  toDate,
} from '@/lib/constants';
import { addImpact, updateImpact, deleteImpact, markRemeasured, setTags, addWitness, deleteWitness, addArtifact, deleteArtifact } from '@/actions/entries';
import { createPerson } from '@/actions/people';
import { useApp, Field, Avatars, errorMessage } from './ui';

const today = () => format(new Date(), 'yyyy-MM-dd');

export function defaultRemeasure(closedMs) {
  return format(addDays(closedMs ? new Date(closedMs) : new Date(), 30), 'yyyy-MM-dd');
}

export function ImpactForm({ initial = {}, remeasureDefault, onSubmit, onCancel, submitLabel = 'Add impact' }) {
  const [f, setF] = useState({
    metric: initial.metric || '',
    unit: initial.unit || '',
    baseline: initial.baseline ?? '',
    result: initial.result ?? '',
    direction: initial.direction || '',
    confidence: initial.confidence || 'measured',
    sourceUrl: initial.source_url || '',
    measuredAt: initial.measured_at || today(),
    remeasureDue: initial.id ? initial.remeasure_due || '' : remeasureDefault || '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const preview = f.metric ? formatImpact({ ...f, baseline: f.baseline === '' ? null : f.baseline, result: f.result === '' ? null : f.result }) : '';
  return (
    <form
      className="form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const direction = f.direction || (f.baseline !== '' && f.result !== '' && Number(f.result) < Number(f.baseline) ? 'down' : 'up');
          await onSubmit({ ...f, direction });
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label="Metric" full>
        <input className="input" value={f.metric} onChange={set('metric')} placeholder="p99 latency, cost per order, tickets per week…" required />
      </Field>
      <Field label="Baseline">
        <input className="input" inputMode="decimal" value={f.baseline} onChange={set('baseline')} placeholder="820" />
      </Field>
      <Field label="Result">
        <input className="input" inputMode="decimal" value={f.result} onChange={set('result')} placeholder="310" />
      </Field>
      <Field label="Unit">
        <input className="input" value={f.unit} onChange={set('unit')} placeholder="ms, $, %, hours" />
      </Field>
      <Field label="Better when">
        <select className="select" value={f.direction} onChange={set('direction')}>
          <option value="">Guess from numbers</option>
          <option value="down">Lower</option>
          <option value="up">Higher</option>
        </select>
      </Field>
      <Field label="Confidence">
        <select className="select" value={f.confidence} onChange={set('confidence')}>
          <option value="measured">Measured</option>
          <option value="estimated">Estimated</option>
        </select>
      </Field>
      <Field label="Measured on">
        <input className="input" type="date" value={f.measuredAt} onChange={set('measuredAt')} />
      </Field>
      <Field label="Source link (dashboard, query)" full>
        <input className="input" type="url" value={f.sourceUrl} onChange={set('sourceUrl')} placeholder="https://…" />
      </Field>
      <Field label="Re-measure on (blank for never)">
        <input className="input" type="date" value={f.remeasureDue} onChange={set('remeasureDue')} />
      </Field>
      <div className="field" style={{ justifyContent: 'flex-end' }}>
        {preview && <span className="card-impact">{preview}</span>}
      </div>
      <div className="full row" style={{ justifyContent: 'flex-end' }}>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button className="btn btn-primary" disabled={busy}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

/** ref: { taskId } or { projectId } */
export function ImpactPanel({ entryRef, impacts, closedMs, autoOpen = false }) {
  const app = useApp();
  const [adding, setAdding] = useState(autoOpen);
  const [editing, setEditing] = useState(null);
  const run = async (fn, msg) => {
    try {
      await fn();
      if (msg) app.toast(msg);
      app.refresh();
      return true;
    } catch (e) {
      app.toast(errorMessage(e), { tone: 'error' });
      return false;
    }
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      {impacts.length === 0 && !adding && <div className="faint small">No impact yet. A number makes this promo evidence.</div>}
      <ul className="list">
        {impacts.map((i) =>
          editing === i.id ? (
            <li key={i.id} style={{ display: 'block' }}>
              <ImpactForm
                initial={i}
                submitLabel="Save impact"
                onCancel={() => setEditing(null)}
                onSubmit={async (f) => (await run(() => updateImpact(i.id, f), 'Impact saved')) && setEditing(null)}
              />
            </li>
          ) : (
            <li key={i.id}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="card-impact">{formatImpact(i)}</div>
                <div className="faint small">
                  {i.task_title && <>From “{i.task_title}” · </>}
                  {i.measured_at && <>Measured {format(toDate(i.measured_at), 'MMM d, yyyy')}</>}
                  {i.remeasure_due && <> · Re-measure {format(toDate(i.remeasure_due), 'MMM d')}</>}
                  {i.source_url && (
                    <>
                      {' · '}
                      <a href={i.source_url} target="_blank" rel="noreferrer">
                        source
                      </a>
                    </>
                  )}
                </div>
              </div>
              {i.remeasure_due && (
                <button className="icon-btn" aria-label="Mark re-measured" title="Mark re-measured" onClick={() => run(() => markRemeasured(i.id), 'Re-measure cleared')}>
                  <RefreshCw size={14} />
                </button>
              )}
              {!i.task_title && (
                <>
                  <button className="icon-btn" aria-label="Edit impact" title="Edit impact" onClick={() => setEditing(i.id)}>
                    <Pencil size={14} />
                  </button>
                  <button className="icon-btn" aria-label="Delete impact" title="Delete impact" onClick={() => run(() => deleteImpact(i.id), 'Impact deleted')}>
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </li>
          )
        )}
      </ul>
      {adding ? (
        <ImpactForm
          remeasureDefault={defaultRemeasure(closedMs)}
          onCancel={() => setAdding(false)}
          onSubmit={async (f) => (await run(() => addImpact({ ...entryRef, ...f }), 'Impact added')) && setAdding(false)}
        />
      ) : (
        <button className="btn btn-sm" onClick={() => setAdding(true)} style={{ alignSelf: 'flex-start' }}>
          <Plus size={14} /> Add impact
        </button>
      )}
    </div>
  );
}

export function TagPanel({ entryType, entryId, selected }) {
  const app = useApp();
  const [sel, setSel] = useState(() => new Set(selected.map((t) => t.id)));
  const toggle = async (tagId) => {
    const next = new Set(sel);
    next.has(tagId) ? next.delete(tagId) : next.add(tagId);
    setSel(next);
    try {
      await setTags(entryType, entryId, [...next]);
      app.refresh();
    } catch (e) {
      app.toast(errorMessage(e), { tone: 'error' });
    }
  };
  const l6 = app.tags.filter((t) => t.type === 'l6');
  const lp = [...app.tags.filter((t) => t.type === 'lp')].sort((a, b) => b.is_differentiator - a.is_differentiator || a.sort - b.sort);
  const group = (items) => (
    <div className="row" style={{ gap: 5 }}>
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`chip chip-toggle ${t.is_differentiator ? 'chip-diff' : ''}`}
          aria-pressed={sel.has(t.id)}
          onClick={() => toggle(t.id)}
          title={t.is_differentiator ? 'Differentiator LP' : undefined}
        >
          {t.label}
          {t.is_differentiator ? ' ★' : ''}
        </button>
      ))}
    </div>
  );
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div>
        <div className="faint small" style={{ marginBottom: 4 }}>
          L6 dimensions
        </div>
        {group(l6)}
      </div>
      <div>
        <div className="faint small" style={{ marginBottom: 4 }}>
          Leadership Principles (★ differentiators)
        </div>
        {group(lp)}
      </div>
    </div>
  );
}

export function PersonPicker({ value, onChange, autoFocus }) {
  const app = useApp();
  const [creating, setCreating] = useState(false);
  const [p, setP] = useState({ name: '', level: '', team: '', role: '', relationship: '' });
  if (creating) {
    return (
      <div className="form-grid" style={{ padding: 10, border: '1px solid var(--border)', borderRadius: 8 }}>
        <Field label="Name">
          <input className="input" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} autoFocus />
        </Field>
        <Field label="Level">
          <select className="select" value={p.level} onChange={(e) => setP({ ...p, level: e.target.value })}>
            <option value="">Unknown</option>
            {LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Field>
        <Field label="Team">
          <input className="input" value={p.team} onChange={(e) => setP({ ...p, team: e.target.value })} />
        </Field>
        <Field label="Relationship">
          <select className="select" value={p.relationship} onChange={(e) => setP({ ...p, relationship: e.target.value })}>
            <option value="">—</option>
            {RELATIONSHIPS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
        <div className="full row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              try {
                const { id } = await createPerson(p);
                await app.reloadLookups();
                onChange(id);
                setCreating(false);
              } catch (e) {
                app.toast(errorMessage(e), { tone: 'error' });
              }
            }}
          >
            Add person
          </button>
        </div>
      </div>
    );
  }
  return (
    <select
      className="select"
      value={value || ''}
      autoFocus={autoFocus}
      onChange={(e) => (e.target.value === '__new' ? setCreating(true) : onChange(e.target.value))}
    >
      <option value="">Pick a person…</option>
      {app.people.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
          {x.level ? ` (${x.level}${x.team ? `, ${x.team}` : ''})` : ''}
        </option>
      ))}
      <option value="__new">+ New person…</option>
    </select>
  );
}

export function WitnessPanel({ entryRef, witnesses }) {
  const app = useApp();
  const [personId, setPersonId] = useState('');
  const [role, setRole] = useState('stakeholder');
  const add = async () => {
    if (!personId) return;
    try {
      await addWitness({ ...entryRef, personId, role });
      setPersonId('');
      app.refresh();
    } catch (e) {
      app.toast(errorMessage(e), { tone: 'error' });
    }
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      {witnesses.length === 0 && <div className="faint small">Who saw this or benefited? L6+ witnesses feed the supporter meter.</div>}
      <ul className="list">
        {witnesses.map((w) => (
          <li key={w.id}>
            <Avatars people={[w]} />
            <span style={{ flex: 1 }}>
              <strong>{w.name}</strong> <span className="faint small">{[w.level, w.team].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="chip">{w.role}</span>
            {w.deletable !== false && (
              <button
                className="icon-btn"
                aria-label={`Remove ${w.name}`}
                title="Remove"
                onClick={async () => {
                  await deleteWitness(w.id);
                  app.refresh();
                }}
              >
                <Trash2 size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <div style={{ flex: 2 }}>
          <PersonPicker value={personId} onChange={setPersonId} />
        </div>
        <select className="select" style={{ flex: 1 }} value={role} onChange={(e) => setRole(e.target.value)} aria-label="Witness role">
          {WITNESS_ROLES.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <button className="btn" onClick={add} disabled={!personId}>
          Add
        </button>
      </div>
    </div>
  );
}

export function ArtifactPanel({ entryRef, artifacts }) {
  const app = useApp();
  const [f, setF] = useState({ type: 'design-doc', title: '', url: '', myRole: 'author', date: today() });
  const [open, setOpen] = useState(false);
  return (
    <div className="stack" style={{ gap: 8 }}>
      {artifacts.length === 0 && !open && <div className="faint small">Docs, code reviews, COEs and launch posts that prove the work.</div>}
      <ul className="list">
        {artifacts.map((a) => (
          <li key={a.id}>
            <span className="chip">{ARTIFACT_TYPE_LABELS[a.type]}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              {a.url ? (
                <a href={a.url} target="_blank" rel="noreferrer">
                  {a.title} <ExternalLink size={11} />
                </a>
              ) : (
                a.title
              )}
              <span className="faint small">
                {' '}
                · {a.my_role}
                {a.date && ` · ${format(toDate(a.date), 'MMM d')}`}
                {a.task_title && ` · from “${a.task_title}”`}
              </span>
            </span>
            {!a.task_title && (
              <button
                className="icon-btn"
                aria-label={`Delete ${a.title}`}
                title="Delete"
                onClick={async () => {
                  await deleteArtifact(a.id);
                  app.refresh();
                }}
              >
                <Trash2 size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {open ? (
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await addArtifact({ ...entryRef, ...f });
              setF({ ...f, title: '', url: '' });
              setOpen(false);
              app.refresh();
            } catch (err) {
              app.toast(errorMessage(err), { tone: 'error' });
            }
          }}
        >
          <Field label="Title" full>
            <input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required autoFocus />
          </Field>
          <Field label="Link" full>
            <input className="input" type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://…" />
          </Field>
          <Field label="Type">
            <select className="select" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
              {ARTIFACT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ARTIFACT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="My role">
            <select className="select" value={f.myRole} onChange={(e) => setF({ ...f, myRole: e.target.value })}>
              <option value="author">Author</option>
              <option value="reviewer">Reviewer</option>
            </select>
          </Field>
          <Field label="Date">
            <input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </Field>
          <div className="row" style={{ justifyContent: 'flex-end', alignSelf: 'end' }}>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn btn-primary">Add</button>
          </div>
        </form>
      ) : (
        <button className="btn btn-sm" onClick={() => setOpen(true)} style={{ alignSelf: 'flex-start' }}>
          <Plus size={14} /> Add artifact
        </button>
      )}
    </div>
  );
}
