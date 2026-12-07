'use client';
import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { X } from 'lucide-react';
import { getTask, saveTaskForm } from '@/actions/tasks';
import { KINDS, KIND_LABELS, WITNESS_ROLES, LEVELS, ARTIFACT_TYPES, ARTIFACT_TYPE_LABELS, formatImpact, initials } from '@/lib/constants';
import { useApp, useData, errorMessage } from './ui';
import { defaultRemeasure } from './EntryPanels';
import { Icon } from './icons';
import styles from './Tracker.module.css';

// Optional extras, shown as "+ Project", "+ Impact"… under the details box.
const GROUPS = [
  ['project', 'Project'],
  ['impact', 'Impact'],
  ['people', 'Who saw it'],
  ['tags', 'L6 & Leadership Principles'],
  ['links', 'Docs & links'],
  ['story', 'Write-up'],
  ['lessons', 'Lessons'],
];
const ROLE_LABELS = { stakeholder: 'Saw it', reviewer: 'Reviewed it', beneficiary: 'Benefited' };

export default function TaskModal({ taskId, weekStart, section, onClose }) {
  const { data: task, error } = useData(() => (taskId ? getTask(taskId) : Promise.resolve(null)), [taskId]);
  if (taskId && !task) return error ? null : <div className={styles.modalOverlay} data-overlay />;
  return <TaskForm key={taskId || 'new'} task={task} weekStart={weekStart} section={section} onClose={onClose} />;
}

function hasText(o, keys) {
  return !!o && keys.some((k) => (o[k] || '').trim());
}

function TaskForm({ task, weekStart, section, onClose }) {
  const app = useApp();
  const isEdit = !!task;
  const [f, setF] = useState(() => ({
    title: task?.title || '',
    description: task?.description || '',
    startDate: task ? format(new Date(task.created_at), 'yyyy-MM-dd') : '',
    projectId: task?.project_id || '',
    newProject: null,
    kind: task?.kind || 'delivery',
    situation: task?.situation || '',
    action: task?.action || '',
    result: task?.result || '',
    lessons: { what: task?.lessons?.what || '', cause: task?.lessons?.cause || '', change: task?.lessons?.change || '' },
    tagIds: (task?.tags || []).map((t) => t.id),
  }));
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  // Lists are staged here and saved together with "Update Task".
  const [removed, setRemoved] = useState({ impacts: [], witnesses: [], artifacts: [] });
  const [impact, setImpact] = useState({ metric: '', baseline: '', result: '', unit: '' });
  const [people, setPeople] = useState([]);
  const [person, setPerson] = useState({ name: '', role: 'stakeholder', level: '' });
  const [links, setLinks] = useState([]);
  const [link, setLink] = useState({ title: '', url: '', type: 'design-doc' });
  const [busy, setBusy] = useState(false);

  const showLessons = task?.status === 'lose' || hasText(task?.lessons, ['what', 'cause', 'change']);
  const filled = {
    project: !!task?.project_id || (task && task.kind !== 'delivery'),
    impact: !!task?.impacts.length,
    people: !!task?.witnesses.length,
    tags: !!task?.tags.length,
    links: !!task?.artifacts.length,
    story: hasText(task, ['situation', 'action', 'result']),
    lessons: hasText(task?.lessons, ['what', 'cause', 'change']),
  };
  const [open, setOpen] = useState(() => new Set(GROUPS.map(([k]) => k).filter((k) => filled[k] || k === section)));
  const [focusKey, setFocusKey] = useState(section || null);
  const openGroup = (k) => {
    setOpen((s) => new Set(s).add(k));
    setFocusKey(k);
  };

  const overlayRef = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  useEffect(() => {
    if (section) overlayRef.current?.querySelector(`#group-${section}`)?.scrollIntoView({ block: 'center' });
  }, [section]);

  const matchPerson = (name) => app.people.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
  const personFromDraft = () => {
    const name = person.name.trim();
    if (!name) return null;
    const known = matchPerson(name);
    return known
      ? { personId: known.id, name: known.name, level: known.level, role: person.role }
      : { name, level: person.level, role: person.role };
  };
  const addPerson = () => {
    const p = personFromDraft();
    if (!p) return;
    setPeople((x) => [...x, p]);
    setPerson({ name: '', role: person.role, level: '' });
  };
  const linkFromDraft = () => {
    const title = link.title.trim() || link.url.trim();
    return title ? { ...link, title, url: link.url.trim(), myRole: 'author', date: format(new Date(), 'yyyy-MM-dd') } : null;
  };
  const addLink = () => {
    const l = linkFromDraft();
    if (!l) return;
    setLinks((x) => [...x, l]);
    setLink({ title: '', url: '', type: link.type });
  };
  const enterAdds = (fn) => (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      fn();
    }
  };

  const impactDraft = impact.metric.trim()
    ? {
        ...impact,
        direction: impact.baseline !== '' && impact.result !== '' && Number(impact.result) < Number(impact.baseline) ? 'down' : 'up',
        confidence: 'measured',
        measuredAt: format(new Date(), 'yyyy-MM-dd'),
        remeasureDue: defaultRemeasure(task?.closed_date),
      }
    : null;

  const submit = async (e) => {
    e.preventDefault();
    if (!f.title.trim() || busy) return;
    setBusy(true);
    const draftPerson = personFromDraft();
    const draftLink = linkFromDraft();
    try {
      await saveTaskForm(task?.id || null, {
        title: f.title,
        description: f.description,
        weekStart,
        startDate: isEdit ? f.startDate : undefined,
        projectId: f.newProject !== null ? null : f.projectId,
        newProject: f.newProject,
        kind: f.kind,
        situation: f.situation,
        action: f.action,
        result: f.result,
        lessons: f.lessons,
        tagIds: f.tagIds,
        removeImpacts: removed.impacts,
        addImpacts: impactDraft ? [impactDraft] : [],
        removeWitnesses: removed.witnesses,
        addWitnesses: [...people, ...(draftPerson ? [draftPerson] : [])],
        removeArtifacts: removed.artifacts,
        addArtifacts: [...links, ...(draftLink ? [draftLink] : [])],
      });
      app.refresh();
      onClose();
    } catch (err) {
      app.toast(errorMessage(err), { tone: 'error', duration: 6000 });
      setBusy(false);
    }
  };

  const remove = (kind, rid) => setRemoved((r) => ({ ...r, [kind]: [...r[kind], rid] }));
  const impacts = (task?.impacts || []).filter((i) => !removed.impacts.includes(i.id));
  const witnesses = (task?.witnesses || []).filter((w) => !removed.witnesses.includes(w.id));
  const artifacts = (task?.artifacts || []).filter((a) => !removed.artifacts.includes(a.id));
  const toggleTag = (tid) => setF((x) => ({ ...x, tagIds: x.tagIds.includes(tid) ? x.tagIds.filter((t) => t !== tid) : [...x.tagIds, tid] }));
  const af = (k) => focusKey === k; // autofocus the first field of a group the user just opened

  // "Remove" on a section: clears it and folds it back into its "+" button. Saved with "Update Task".
  const clearGroup = (k) => {
    if (k === 'project') setF((x) => ({ ...x, projectId: '', newProject: null, kind: 'delivery' }));
    if (k === 'impact') {
      setRemoved((r) => ({ ...r, impacts: (task?.impacts || []).map((i) => i.id) }));
      setImpact({ metric: '', baseline: '', result: '', unit: '' });
    }
    if (k === 'people') {
      setRemoved((r) => ({ ...r, witnesses: (task?.witnesses || []).map((w) => w.id) }));
      setPeople([]);
      setPerson({ name: '', role: 'stakeholder', level: '' });
    }
    if (k === 'tags') setF((x) => ({ ...x, tagIds: [] }));
    if (k === 'links') {
      setRemoved((r) => ({ ...r, artifacts: (task?.artifacts || []).map((a) => a.id) }));
      setLinks([]);
      setLink({ title: '', url: '', type: 'design-doc' });
    }
    if (k === 'story') setF((x) => ({ ...x, situation: '', action: '', result: '' }));
    if (k === 'lessons') setF((x) => ({ ...x, lessons: { what: '', cause: '', change: '' } }));
    setOpen((s) => {
      const n = new Set(s);
      n.delete(k);
      return n;
    });
    if (focusKey === k) setFocusKey(null);
  };

  const pills = GROUPS.filter(([k]) => !open.has(k) && (k !== 'lessons' || showLessons));
  const isNewPerson = person.name.trim() && !matchPerson(person.name);

  const groups = {
    project: (
      <>
        <div className={styles.fieldRow}>
          {f.newProject !== null ? (
            <input
              className={styles.smallInput}
              autoFocus
              placeholder="New project name"
              value={f.newProject}
              onChange={(e) => setF((x) => ({ ...x, newProject: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setF((x) => ({ ...x, newProject: null }));
                }
              }}
              aria-label="New project name"
            />
          ) : (
            <select
              className={styles.smallInput}
              style={{ flex: 1 }}
              autoFocus={af('project')}
              value={f.projectId}
              onChange={(e) => (e.target.value === '__new' ? setF((x) => ({ ...x, newProject: '' })) : set('projectId')(e))}
              aria-label="Project"
            >
              <option value="">No project</option>
              {app.projects
                .filter((p) => p.status !== 'archived' || p.id === f.projectId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              <option value="__new">+ New project…</option>
            </select>
          )}
          <select className={styles.smallInput} value={f.kind} onChange={set('kind')} aria-label="Type of work" title="Type of work">
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.groupHint}>Type of work: design reviews, interviews, mentoring and COEs count as L6 evidence on their own.</div>
      </>
    ),
    impact: (
      <>
        {section === 'impact' && !impacts.length && (
          <div className={styles.groupHint}>What changed because of this? A before and after number turns a win into promo evidence.</div>
        )}
        {impacts.map((i) => (
          <div key={i.id} className={styles.item}>
            <span className={styles.itemText} style={{ color: 'var(--status-complete)', fontWeight: 700 }}>
              {formatImpact(i)}
            </span>
            <button type="button" className={styles.removeBtn} onClick={() => remove('impacts', i.id)} aria-label={`Remove ${i.metric}`}>
              <X size={14} />
            </button>
          </div>
        ))}
        <input
          className={styles.smallInput}
          autoFocus={af('impact')}
          placeholder={impacts.length ? 'Another metric' : 'What changed? e.g. p99 latency, cost per order'}
          value={impact.metric}
          onChange={(e) => setImpact({ ...impact, metric: e.target.value })}
          aria-label="Metric"
        />
        <div className={styles.fieldRow}>
          <input className={styles.smallInput} inputMode="decimal" placeholder="Before" value={impact.baseline} onChange={(e) => setImpact({ ...impact, baseline: e.target.value })} aria-label="Before" />
          <input className={styles.smallInput} inputMode="decimal" placeholder="After" value={impact.result} onChange={(e) => setImpact({ ...impact, result: e.target.value })} aria-label="After" />
          <input className={`${styles.smallInput} ${styles.narrow}`} placeholder="Unit" value={impact.unit} onChange={(e) => setImpact({ ...impact, unit: e.target.value })} aria-label="Unit" />
        </div>
        {impactDraft && <div className={styles.groupHint}>Will show as: <strong style={{ color: 'var(--status-complete)' }}>{formatImpact(impactDraft)}</strong> · reminder to re-measure in 30 days</div>}
      </>
    ),
    people: (
      <>
        {[...witnesses.map((w) => ({ ...w, key: w.id, saved: true })), ...people.map((p, i) => ({ ...p, key: `new-${i}`, idx: i }))].map((w) => (
          <div key={w.key} className={styles.item}>
            <span className={styles.taskPill}>{initials(w.name)}</span>
            <span className={styles.itemText}>
              {w.name}
              {w.level && <span style={{ opacity: 0.6 }}> · {w.level}</span>}
              <span style={{ opacity: 0.6 }}> · {ROLE_LABELS[w.role] || w.role}</span>
            </span>
            <button
              type="button"
              className={styles.removeBtn}
              onClick={() => (w.saved ? remove('witnesses', w.id) : setPeople((x) => x.filter((_, j) => j !== w.idx)))}
              aria-label={`Remove ${w.name}`}
            >
              <X size={14} />
            </button>
          </div>
        ))}
        <div className={styles.fieldRow}>
          <input
            className={styles.smallInput}
            autoFocus={af('people')}
            list="wt-people"
            placeholder="Name"
            value={person.name}
            onChange={(e) => setPerson({ ...person, name: e.target.value })}
            onKeyDown={enterAdds(addPerson)}
            aria-label="Person"
          />
          <datalist id="wt-people">
            {app.people.map((p) => (
              <option key={p.id} value={p.name}>
                {[p.level, p.team].filter(Boolean).join(' · ')}
              </option>
            ))}
          </datalist>
          {isNewPerson && (
            <select className={styles.smallInput} value={person.level} onChange={(e) => setPerson({ ...person, level: e.target.value })} aria-label="Their level">
              <option value="">Level?</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          )}
          <select className={styles.smallInput} value={person.role} onChange={(e) => setPerson({ ...person, role: e.target.value })} aria-label="Role">
            {WITNESS_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <button type="button" className={styles.rangePresetBtn} onClick={addPerson} disabled={!person.name.trim()}>
            Add
          </button>
        </div>
        <div className={styles.groupHint}>L6+ people count toward your supporter meter. Someone who benefited also counts as impact.</div>
      </>
    ),
    tags: (
      <>
        {[
          ['l6', 'L6 dimensions'],
          ['lp', 'Leadership Principles (★ differentiators)'],
        ].map(([type, label]) => (
          <div key={type}>
            <div className={styles.chipLabel}>{label}</div>
            <div className={styles.chips}>
              {app.tags
                .filter((t) => t.type === type)
                .sort((a, b) => b.is_differentiator - a.is_differentiator || a.sort - b.sort)
                .map((t, i) => (
                  <button
                    key={t.id}
                    type="button"
                    className={styles.chipToggle}
                    aria-pressed={f.tagIds.includes(t.id)}
                    onClick={() => toggleTag(t.id)}
                    autoFocus={af('tags') && type === 'l6' && i === 0}
                  >
                    {t.label}
                    {t.is_differentiator ? ' ★' : ''}
                  </button>
                ))}
            </div>
          </div>
        ))}
      </>
    ),
    links: (
      <>
        {[...artifacts.map((a) => ({ ...a, key: a.id, saved: true })), ...links.map((l, i) => ({ ...l, key: `new-${i}`, idx: i }))].map((a) => (
          <div key={a.key} className={styles.item}>
            <span className={styles.taskPill}>{ARTIFACT_TYPE_LABELS[a.type]}</span>
            <span className={styles.itemText}>
              {a.url ? (
                <a href={a.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
                  {a.title}
                </a>
              ) : (
                a.title
              )}
            </span>
            <button
              type="button"
              className={styles.removeBtn}
              onClick={() => (a.saved ? remove('artifacts', a.id) : setLinks((x) => x.filter((_, j) => j !== a.idx)))}
              aria-label={`Remove ${a.title}`}
            >
              <X size={14} />
            </button>
          </div>
        ))}
        <div className={styles.fieldRow}>
          <input className={styles.smallInput} autoFocus={af('links')} placeholder="Title" value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} onKeyDown={enterAdds(addLink)} aria-label="Link title" />
          <select className={styles.smallInput} value={link.type} onChange={(e) => setLink({ ...link, type: e.target.value })} aria-label="Type">
            {ARTIFACT_TYPES.map((t) => (
              <option key={t} value={t}>
                {ARTIFACT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.fieldRow}>
          <input className={styles.smallInput} type="url" placeholder="https://…" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} onKeyDown={enterAdds(addLink)} aria-label="Link" />
          <button type="button" className={styles.rangePresetBtn} onClick={addLink} disabled={!link.title.trim() && !link.url.trim()}>
            Add
          </button>
        </div>
      </>
    ),
    story: (
      <>
        {[
          ['situation', 'Situation: what was the problem, and why did it matter?'],
          ['action', 'Action: what did you do? Decisions, trade-offs, who you brought along.'],
          ['result', 'Result: what changed?'],
        ].map(([k, ph], i) => (
          <textarea key={k} className={styles.smallInput} autoFocus={af('story') && i === 0} placeholder={ph} value={f[k]} onChange={set(k)} aria-label={k} />
        ))}
      </>
    ),
    lessons: (
      <>
        {[
          ['what', 'What happened?'],
          ['cause', 'Root cause?'],
          ['change', 'What changed afterwards?'],
        ].map(([k, ph], i) => (
          <textarea
            key={k}
            className={styles.smallInput}
            autoFocus={af('lessons') && i === 0}
            placeholder={ph}
            value={f.lessons[k]}
            onChange={(e) => setF((x) => ({ ...x, lessons: { ...x.lessons, [k]: e.target.value } }))}
            aria-label={ph}
          />
        ))}
        <div className={styles.groupHint}>A loss with lessons counts as evidence for Learn and Be Curious.</div>
      </>
    ),
  };

  return (
    <div className={styles.modalOverlay} ref={overlayRef} data-overlay onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`${styles.modalContent} ${styles.modalScroll}`} role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit Task' : 'Add New Task'}>
        <div className={styles.modalHeader}>
          <h3>{isEdit ? 'Edit Task' : 'Add New Task'}</h3>
          <button type="button" onClick={onClose} className={styles.closeBtn} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <form onSubmit={submit} className={styles.modalForm}>
          <input type="text" placeholder="What needs to be done?" value={f.title} onChange={set('title')} className={styles.modalInput} autoFocus={!section} aria-label="Title" />
          <textarea placeholder="Add details (optional)" value={f.description} onChange={set('description')} className={styles.modalTextarea} aria-label="Details" />
          {isEdit && (
            <label className={styles.modalDateLabel}>
              Start date
              <input type="date" value={f.startDate} onChange={set('startDate')} className={styles.modalInput} />
            </label>
          )}

          {GROUPS.filter(([k]) => open.has(k)).map(([k, label]) => (
            <div key={k} id={`group-${k}`} className={styles.group}>
              <div className={styles.groupHead}>
                <span>
                  <Icon name={k} size={14} style={{ marginRight: '0.4rem' }} />
                  {label}
                </span>
                <button type="button" className={styles.groupRemove} onClick={() => clearGroup(k)} title={`Clear ${label.toLowerCase()} from this task`}>
                  <X size={12} /> Remove
                </button>
              </div>
              {groups[k]}
            </div>
          ))}

          {pills.length > 0 && (
            <div className={styles.addRow}>
              <span className={styles.addRowLabel}>Add to your L6 case · optional</span>
              {pills.map(([k, label]) => (
                <button key={k} type="button" className={styles.rangePresetBtn} onClick={() => openGroup(k)}>
                  <Icon name={k} size={12} /> {label}
                </button>
              ))}
            </div>
          )}

          <div className={styles.formFoot}>
            <button type="submit" className={styles.submitBtn} disabled={busy || !f.title.trim()}>
              {isEdit ? 'Update Task' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
