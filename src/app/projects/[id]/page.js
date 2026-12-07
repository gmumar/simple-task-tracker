'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { format } from 'date-fns';
import { Pencil, ShieldAlert, ShieldCheck, Archive } from 'lucide-react';
import { getProject, updateProject, setProjectStatus, approveScope, clearScopeApproval } from '@/actions/projects';
import { toDate } from '@/lib/constants';
import { useApp, useData, Dialog, Field, StatusBadge, Avatars, errorMessage } from '@/components/ui';
import { ImpactPanel, TagPanel, WitnessPanel, ArtifactPanel } from '@/components/EntryPanels';
import ProjectForm from '@/components/ProjectForm';

function ScopeApproval({ p }) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ approvedBy: '', notes: '', date: format(new Date(), 'yyyy-MM-dd') });
  if (p.scope_approved_at) {
    return (
      <div className="panel" style={{ borderColor: 'color-mix(in srgb, var(--ok) 40%, transparent)' }}>
        <div className="row">
          <ShieldCheck size={16} style={{ color: 'var(--ok)' }} aria-hidden="true" />
          <strong>
            Scope approved by {p.scope_approved_by} on {format(new Date(p.scope_approved_at), 'MMM d, yyyy')}
          </strong>
          <span className="spacer" />
          <button
            className="btn btn-sm btn-ghost"
            onClick={async () => {
              await clearScopeApproval(p.id);
              app.refresh();
            }}
          >
            Clear
          </button>
        </div>
        {p.scope_notes && <p className="muted" style={{ marginTop: 6 }}>{p.scope_notes}</p>}
      </div>
    );
  }
  return (
    <div className="banner" style={{ marginBottom: 0 }}>
      <ShieldAlert size={16} style={{ color: 'var(--warn)', marginTop: 2 }} aria-hidden="true" />
      <div style={{ flex: 1 }}>
        <strong>Scope not approved.</strong> <span className="muted">Confirm with your manager that this project is L6 scope, and record it here.</span>
        {open && (
          <form
            className="form-grid"
            style={{ marginTop: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await approveScope(p.id, f);
                setOpen(false);
                app.refresh();
              } catch (err) {
                app.toast(errorMessage(err), { tone: 'error' });
              }
            }}
          >
            <Field label="Approved by">
              <input className="input" value={f.approvedBy} onChange={(e) => setF({ ...f, approvedBy: e.target.value })} required autoFocus />
            </Field>
            <Field label="Date">
              <input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </Field>
            <Field label="Notes" full>
              <textarea className="textarea" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="What they said about scope and level" />
            </Field>
            <div className="full dialog-actions" style={{ marginTop: 0 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn btn-primary">Save approval</button>
            </div>
          </form>
        )}
      </div>
      {!open && (
        <button className="btn btn-sm" onClick={() => setOpen(true)}>
          Scope approved…
        </button>
      )}
    </div>
  );
}

export default function ProjectPage() {
  const { id } = useParams();
  const app = useApp();
  const { data: p, loading } = useData(() => getProject(id), [id]);
  const [editing, setEditing] = useState(false);

  if (!p) return loading ? <div className="faint">Loading…</div> : <div className="empty">Project not found.</div>;

  const tagLabel = Object.fromEntries(app.tags.map((t) => [t.key, t]));
  const rolled = Object.entries(p.tagCounts).sort((a, b) => b[1] - a[1]);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div>
        <div className="page-head" style={{ marginBottom: 4 }}>
          <h1 className="page-title">{p.name}</h1>
          <span className="chip">{p.scope}</span>
          <span className="chip">{p.status}</span>
          <span className="spacer" />
          <button className="btn" onClick={() => setEditing(true)}>
            <Pencil size={14} /> Edit
          </button>
          {p.status !== 'archived' ? (
            <button
              className="btn btn-ghost"
              onClick={async () => {
                await setProjectStatus(p.id, 'archived');
                app.refresh();
                app.toast('Project archived', {
                  action: {
                    label: 'Undo',
                    onClick: async () => {
                      await setProjectStatus(p.id, p.status);
                      app.refresh();
                    },
                  },
                });
              }}
            >
              <Archive size={14} /> Archive
            </button>
          ) : (
            <button
              className="btn btn-ghost"
              onClick={async () => {
                await setProjectStatus(p.id, 'active');
                app.refresh();
              }}
            >
              Unarchive
            </button>
          )}
        </div>
        <div className="muted small">
          {p.start_date && format(toDate(p.start_date), 'MMM d, yyyy')} – {p.end_date ? format(toDate(p.end_date), 'MMM d, yyyy') : 'present'}
        </div>
        {p.summary && <p style={{ marginTop: 8, maxWidth: 760 }}>{p.summary}</p>}
      </div>

      <ScopeApproval p={p} />

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="panel">
          <h2 className="panel-title">
            Entries <span className="count">{p.tasks.length}</span>
          </h2>
          {p.tasks.length === 0 ? (
            <div className="faint small">
              No tasks yet. Open a task on the Week page and pick this project under “+ Project”.
            </div>
          ) : (
            <ul className="list">
              {[...p.tasks].reverse().map((t) => (
                <li key={t.id}>
                  <StatusBadge status={t.status} showLabel={false} />
                  <button className="link-btn" style={{ flex: 1, minWidth: 0 }} onClick={() => app.openTask(t.id)}>
                    {t.title}
                  </button>
                  <Avatars people={t.witnesses} max={2} />
                  <span className="faint small">{format(new Date(t.closed_date || t.created_at), 'MMM d')}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <h2 className="panel-title">
            Impact <span className="count">{p.impacts.length}</span>
          </h2>
          <ImpactPanel entryRef={{ projectId: p.id }} impacts={p.impacts} />
        </section>

        <section className="panel">
          <h2 className="panel-title">Evidence rolled up from entries</h2>
          {rolled.length === 0 ? (
            <div className="faint small">Tag entries to show which L6 dimensions and LPs this project proves.</div>
          ) : (
            <div className="row" style={{ gap: 4 }}>
              {rolled.map(([k, n]) => (
                <span key={k} className={`chip chip-lp ${tagLabel[k]?.is_differentiator ? 'chip-diff' : ''}`}>
                  {tagLabel[k]?.label || k} · {n}
                </span>
              ))}
            </div>
          )}
          <h3 className="section-title" style={{ marginTop: 16 }}>
            Project-level tags
          </h3>
          <TagPanel key={p.id} entryType="project" entryId={p.id} selected={p.ownTags} />
        </section>

        <section className="panel">
          <h2 className="panel-title">
            People <span className="count">{p.people.length}</span>
          </h2>
          {p.people.length > 0 && (
            <ul className="list" style={{ marginBottom: 12 }}>
              {p.people.map((x) => (
                <li key={x.id}>
                  <Avatars people={[x]} />
                  <Link href={`/people/${x.id}`} style={{ flex: 1 }}>
                    {x.name}
                  </Link>
                  <span className="faint small">
                    {[x.level, x.team].filter(Boolean).join(' · ')} · {x.roles.join(', ')} · {x.count}×
                  </span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="section-title">Project stakeholders</h3>
          <WitnessPanel entryRef={{ projectId: p.id }} witnesses={p.projectWitnesses} />
        </section>

        <section className="panel" style={{ gridColumn: '1 / -1' }}>
          <h2 className="panel-title">
            Artifacts <span className="count">{p.artifacts.length}</span>
          </h2>
          <ArtifactPanel entryRef={{ projectId: p.id }} artifacts={p.artifacts} />
        </section>
      </div>

      {editing && (
        <Dialog title="Edit project" onClose={() => setEditing(false)}>
          <ProjectForm
            initial={p}
            onCancel={() => setEditing(false)}
            onSubmit={async (f) => {
              try {
                await updateProject(p.id, f);
                setEditing(false);
                app.refresh();
              } catch (e) {
                app.toast(errorMessage(e), { tone: 'error' });
              }
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
