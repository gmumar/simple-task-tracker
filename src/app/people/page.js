'use client';
import { useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { Plus, Quote, X } from 'lucide-react';
import { listPeople, createPerson, addKudos, listKudos, deleteKudos } from '@/actions/people';
import { isL6Plus, toDate } from '@/lib/constants';
import { useApp, useData, Dialog, Field, Avatars, errorMessage } from '@/components/ui';
import { PersonPicker } from '@/components/EntryPanels';
import PersonForm from '@/components/PersonForm';
import TaskPicker from '@/components/TaskPicker';

const DAY = 86400000;

function KudosForm({ onDone }) {
  const app = useApp();
  const [f, setF] = useState({ quote: '', personId: '', date: format(new Date(), 'yyyy-MM-dd'), sourceUrl: '', task: null });
  const [picking, setPicking] = useState(false);
  return (
    <form
      className="form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await addKudos({ quote: f.quote, personId: f.personId, date: f.date, sourceUrl: f.sourceUrl, taskId: f.task?.id });
          app.toast('Kudos saved');
          app.refresh();
          onDone();
        } catch (err) {
          app.toast(errorMessage(err), { tone: 'error' });
        }
      }}
    >
      <Field label="Quote (paste it)" full>
        <textarea className="textarea" value={f.quote} onChange={(e) => setF({ ...f, quote: e.target.value })} required autoFocus />
      </Field>
      <Field label="From">
        <PersonPicker value={f.personId} onChange={(personId) => setF({ ...f, personId })} />
      </Field>
      <Field label="Date">
        <input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
      </Field>
      <Field label="Source link (email, chat, doc)" full>
        <input className="input" type="url" value={f.sourceUrl} onChange={(e) => setF({ ...f, sourceUrl: e.target.value })} />
      </Field>
      <div className="field full">
        <span>Linked entry (optional)</span>
        {f.task ? (
          <div className="row">
            <span className="chip chip-project">{f.task.title}</span>
            <button type="button" className="icon-btn" aria-label="Remove link" onClick={() => setF({ ...f, task: null })}>
              <X size={14} />
            </button>
          </div>
        ) : picking ? (
          <TaskPicker
            onPick={(task) => {
              setF({ ...f, task });
              setPicking(false);
            }}
          />
        ) : (
          <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setPicking(true)}>
            Link to an entry…
          </button>
        )}
      </div>
      <div className="full dialog-actions">
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          Cancel
        </button>
        <button className="btn btn-primary" disabled={!f.personId}>
          Save kudos
        </button>
      </div>
    </form>
  );
}

export default function PeoplePage() {
  const app = useApp();
  const { data: people } = useData(() => listPeople());
  const { data: kudos } = useData(() => listKudos());
  const [adding, setAdding] = useState(false);
  const [addingKudos, setAddingKudos] = useState(false);
  const [onlyL6, setOnlyL6] = useState(false);
  const [now] = useState(() => Date.now());

  const rows = (people || []).filter((p) => !onlyL6 || isL6Plus(p.level));

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <span className="page-sub">Everyone who saw or benefited from the work.</span>
        <span className="spacer" />
        <label className="row small muted">
          <input type="checkbox" checked={onlyL6} onChange={(e) => setOnlyL6(e.target.checked)} /> L6+ only
        </label>
        <button className="btn" onClick={() => setAddingKudos(true)}>
          <Quote size={15} /> Add kudos
        </button>
        <button className="btn btn-primary" onClick={() => setAdding(true)}>
          <Plus size={15} /> New person
        </button>
      </div>

      {!people ? (
        <div className="faint">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="empty" style={{ padding: 40 }}>
          No people yet. Add one here, or from “+ Who saw it” in any task.
        </div>
      ) : (
        <div className="panel" style={{ padding: 0, overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Level</th>
                <th>Role</th>
                <th>Team</th>
                <th>Relationship</th>
                <th className="num">Saw</th>
                <th className="num">Kudos</th>
                <th>Last seen</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const stale = isL6Plus(p.level) && (!p.last_seen || p.last_seen < now - 90 * DAY);
                return (
                  <tr key={p.id}>
                    <td>
                      <div className="row" style={{ flexWrap: 'nowrap' }}>
                        <Avatars people={[p]} />
                        <Link href={`/people/${p.id}`} style={{ fontWeight: 700 }}>
                          {p.name}
                        </Link>
                      </div>
                    </td>
                    <td>{p.level ? <span className={`chip ${isL6Plus(p.level) ? 'chip-project' : ''}`}>{p.level}</span> : <span className="chip chip-warn">set level</span>}</td>
                    <td>{p.role || <span className="faint">—</span>}</td>
                    <td>{p.team || <span className="faint">—</span>}</td>
                    <td>{p.relationship || <span className="faint">—</span>}</td>
                    <td className="num">{p.witnessed}</td>
                    <td className="num">{p.kudos_count}</td>
                    <td>
                      {p.last_seen ? format(new Date(p.last_seen), 'MMM d, yyyy') : <span className="faint">never</span>}
                      {stale && <div className="chip chip-warn">90+ days</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <section className="panel">
        <h2 className="panel-title">
          Kudos inbox <span className="count">{kudos?.length || 0}</span>
          <span className="spacer" />
          <button className="btn btn-sm" onClick={() => setAddingKudos(true)}>
            <Plus size={13} /> Paste kudos
          </button>
        </h2>
        {!kudos || kudos.length === 0 ? (
          <div className="faint small">Paste praise from email, chat or reviews. It shows on the person, the linked entry and the promo export.</div>
        ) : (
          <ul className="list">
            {kudos.map((k) => (
              <li key={k.id} style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <div className="quote">“{k.quote}”</div>
                  <div className="faint small" style={{ marginTop: 4 }}>
                    <Link href={`/people/${k.person_id}`}>{k.person_name}</Link>
                    {k.level && ` (${k.level})`} · {format(toDate(k.date), 'MMM d, yyyy')}
                    {k.task_title && (
                      <>
                        {' · '}
                        <button className="link-btn small" onClick={() => app.openTask(k.task_id)}>
                          {k.task_title}
                        </button>
                      </>
                    )}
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
                <button
                  className="icon-btn"
                  aria-label="Delete kudos"
                  onClick={async () => {
                    await deleteKudos(k.id);
                    app.refresh();
                  }}
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {adding && (
        <Dialog title="New person" onClose={() => setAdding(false)}>
          <PersonForm
            submitLabel="Add person"
            onCancel={() => setAdding(false)}
            onSubmit={async (f) => {
              try {
                await createPerson(f);
                setAdding(false);
                app.refresh();
              } catch (e) {
                app.toast(errorMessage(e), { tone: 'error' });
              }
            }}
          />
        </Dialog>
      )}
      {addingKudos && (
        <Dialog title="Add kudos" onClose={() => setAddingKudos(false)}>
          <KudosForm onDone={() => setAddingKudos(false)} />
        </Dialog>
      )}
    </div>
  );
}
