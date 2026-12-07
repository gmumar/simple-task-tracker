'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Plus, ShieldAlert, ShieldCheck } from 'lucide-react';
import { getPortfolio, createProject } from '@/actions/projects';
import { L6_DIMENSIONS } from '@/lib/constants';
import { useApp, useData, Dialog, Avatars, errorMessage } from '@/components/ui';
import ProjectForm from '@/components/ProjectForm';

const dimShort = Object.fromEntries(L6_DIMENSIONS.map((d) => [d.key, d.label]));

function Dims({ dims, total }) {
  return (
    <div>
      <strong>{dims.length}</strong>
      <span className="faint">/{total}</span>
      <div className="row" style={{ gap: 3, marginTop: 3 }}>
        {dims.map((k) => (
          <span key={k} className="chip chip-lp">
            {dimShort[k]}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function ProjectsPage() {
  const app = useApp();
  const [archived, setArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const { data } = useData(() => getPortfolio({ includeArchived: archived }), [archived]);

  return (
    <div>
      <div className="page-head">
        <span className="page-sub">The 3–5 big pieces of work the promo doc is built on.</span>
        <span className="spacer" />
        <label className="row small muted">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Show archived
        </label>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          <Plus size={15} /> New project
        </button>
      </div>

      {!data ? (
        <div className="faint">Loading…</div>
      ) : data.rows.length === 0 ? (
        <div className="empty" style={{ padding: 40 }}>
          No projects yet. Create one here, or from “+ Project” in any task.
        </div>
      ) : (
        <div className="panel" style={{ padding: 0, overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Scope</th>
                <th className="num">Entries</th>
                <th className="num">Impacts</th>
                <th>L6 dimensions covered</th>
                <th>Witnesses</th>
                <th className="num">Artifacts</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/projects/${r.id}`} style={{ fontWeight: 700 }}>
                      {r.name}
                    </Link>
                    <div className="row" style={{ gap: 4, marginTop: 3 }}>
                      <span className="chip">{r.status}</span>
                      {r.scope_approved_at ? (
                        <span className="chip chip-ok" title="Scope approved">
                          <ShieldCheck size={11} aria-hidden="true" /> scope approved
                        </span>
                      ) : (
                        <span className="chip chip-warn" title="Scope not approved">
                          <ShieldAlert size={11} aria-hidden="true" /> scope not approved
                        </span>
                      )}
                    </div>
                  </td>
                  <td>{r.scope}</td>
                  <td className="num">
                    {r.taskCount}
                    {r.winCount > 0 && <div className="faint small">{r.winCount} wins</div>}
                  </td>
                  <td className="num">{r.impactCount}</td>
                  <td>
                    <Dims dims={r.dims} total={data.l6Count} />
                  </td>
                  <td>
                    <Avatars people={r.people} max={5} />
                    {r.people.length === 0 && <span className="faint">—</span>}
                  </td>
                  <td className="num">{r.artifactCount}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>All projects</td>
                <td />
                <td className="num">{data.total.taskCount}</td>
                <td className="num">{data.total.impactCount}</td>
                <td>
                  <Dims dims={data.total.dims} total={data.l6Count} />
                </td>
                <td>
                  {data.total.people.length} people
                  <div className="faint small">{[...new Set(data.total.people.map((p) => p.team).filter(Boolean))].length} teams</div>
                </td>
                <td className="num">{data.total.artifactCount}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {data && data.unassigned > 0 && (
        <p className="faint small" style={{ marginTop: 10 }}>
          {data.unassigned} entries are unassigned. Open a task and use “+ Project” to link it.
        </p>
      )}

      {creating && (
        <Dialog title="New project" onClose={() => setCreating(false)}>
          <ProjectForm
            submitLabel="Create project"
            onCancel={() => setCreating(false)}
            onSubmit={async (f) => {
              try {
                await createProject(f);
                setCreating(false);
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
