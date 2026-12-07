'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { Pencil, Trash2 } from 'lucide-react';
import { getPerson, updatePerson, deletePerson } from '@/actions/people';
import { isL6Plus, toDate } from '@/lib/constants';
import { useApp, useData, Dialog, StatusBadge, Avatars, errorMessage } from '@/components/ui';
import PersonForm from '@/components/PersonForm';

export default function PersonPage() {
  const { id } = useParams();
  const router = useRouter();
  const app = useApp();
  const { data: p, loading } = useData(() => getPerson(id), [id]);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!p) return loading ? <div className="faint">Loading…</div> : <div className="empty">Person not found.</div>;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div>
        <div className="page-head" style={{ marginBottom: 4 }}>
          <Avatars people={[p]} />
          <h1 className="page-title">{p.name}</h1>
          {p.level && <span className={`chip ${isL6Plus(p.level) ? 'chip-project' : ''}`}>{p.level}</span>}
          <span className="spacer" />
          <button className="btn" onClick={() => setEditing(true)}>
            <Pencil size={14} /> Edit
          </button>
          <button className="btn btn-ghost btn-danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={14} /> Delete
          </button>
        </div>
        <div className="muted">{[p.role, p.team, p.relationship].filter(Boolean).join(' · ') || 'Add their role, level and team so they count on the supporter meter.'}</div>
        {p.notes && <p style={{ marginTop: 8 }}>{p.notes}</p>}
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="panel">
          <h2 className="panel-title">
            What they saw <span className="count">{p.tasks.length + p.projects.length}</span>
          </h2>
          {p.tasks.length + p.projects.length === 0 ? (
            <div className="faint small">Not a witness on anything yet.</div>
          ) : (
            <ul className="list">
              {p.projects.map((x) => (
                <li key={x.witness_id}>
                  <span className="chip chip-project">Project</span>
                  <Link href={`/projects/${x.id}`} style={{ flex: 1 }}>
                    {x.name}
                  </Link>
                  <span className="faint small">{x.role}</span>
                </li>
              ))}
              {p.tasks.map((t) => (
                <li key={t.witness_id}>
                  <StatusBadge status={t.status} showLabel={false} />
                  <button className="link-btn" style={{ flex: 1, minWidth: 0 }} onClick={() => app.openTask(t.id)}>
                    {t.title}
                  </button>
                  <span className="faint small">
                    {t.role} · {format(new Date(t.closed_date || t.created_at), 'MMM d')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel">
          <h2 className="panel-title">
            Kudos <span className="count">{p.kudos.length}</span>
          </h2>
          {p.kudos.length === 0 ? (
            <div className="faint small">No kudos from {p.name} yet.</div>
          ) : (
            <div className="stack">
              {p.kudos.map((k) => (
                <div key={k.id}>
                  <div className="quote">“{k.quote}”</div>
                  <div className="faint small" style={{ marginTop: 4 }}>
                    {format(toDate(k.date), 'MMM d, yyyy')}
                    {k.task_title && ` · ${k.task_title}`}
                    {k.source_url && (
                      <>
                        {' · '}
                        <a href={k.source_url} target="_blank" rel="noreferrer">
                          source
                        </a>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {editing && (
        <Dialog title="Edit person" onClose={() => setEditing(false)}>
          <PersonForm
            initial={p}
            onCancel={() => setEditing(false)}
            onSubmit={async (f) => {
              try {
                await updatePerson(p.id, f);
                setEditing(false);
                app.refresh();
              } catch (e) {
                app.toast(errorMessage(e), { tone: 'error' });
              }
            }}
          />
        </Dialog>
      )}
      {confirmDelete && (
        <Dialog title={`Delete ${p.name}?`} onClose={() => setConfirmDelete(false)}>
          <p className="muted">This removes them as a witness everywhere and deletes their kudos. It cannot be undone.</p>
          <div className="dialog-actions">
            <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              style={{ background: 'var(--danger)' }}
              onClick={async () => {
                await deletePerson(p.id);
                app.refresh();
                router.push('/people');
              }}
            >
              Delete
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
