'use server';

import { getDb, uid } from '@/lib/db';
import { hydrateTasks, getTaskRows, entryTags, witnessesFor } from '@/lib/queries';
import { effectiveTagKeys, isEvidence } from '@/lib/evidence';
import { PROJECT_SCOPES, PROJECT_STATUSES } from '@/lib/constants';
import { oneOf, str, dateStr, id } from '@/lib/validate';

function projectFields(f) {
  return {
    name: str(f.name, 'Name', { required: true, max: 200 }),
    summary: str(f.summary, 'Summary'),
    scope: oneOf(f.scope || 'team', PROJECT_SCOPES, 'scope'),
    status: oneOf(f.status || 'active', PROJECT_STATUSES, 'status'),
    start_date: dateStr(f.startDate, 'start date'),
    end_date: dateStr(f.endDate, 'end date'),
  };
}

export async function createProject(fields) {
  const v = projectFields(fields);
  const pid = uid();
  getDb()
    .prepare(
      `INSERT INTO projects (id, name, summary, scope, status, start_date, end_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(pid, v.name, v.summary, v.scope, v.status, v.start_date, v.end_date, Date.now());
  return { id: pid };
}

export async function updateProject(projectId, fields) {
  const v = projectFields(fields);
  getDb()
    .prepare(`UPDATE projects SET name = ?, summary = ?, scope = ?, status = ?, start_date = ?, end_date = ? WHERE id = ?`)
    .run(v.name, v.summary, v.scope, v.status, v.start_date, v.end_date, id(projectId, 'project'));
  return true;
}

export async function setProjectStatus(projectId, status) {
  getDb().prepare(`UPDATE projects SET status = ? WHERE id = ?`).run(oneOf(status, PROJECT_STATUSES, 'status'), id(projectId, 'project'));
  return true;
}

/** F10 */
export async function approveScope(projectId, { approvedBy, notes, date }) {
  const d = dateStr(date, 'date');
  const at = d ? new Date(`${d}T12:00:00`).getTime() : Date.now();
  getDb()
    .prepare(`UPDATE projects SET scope_approved_at = ?, scope_approved_by = ?, scope_notes = ? WHERE id = ?`)
    .run(at, str(approvedBy, 'Approved by', { required: true, max: 200 }), str(notes, 'Notes'), id(projectId, 'project'));
  return true;
}

export async function clearScopeApproval(projectId) {
  getDb()
    .prepare(`UPDATE projects SET scope_approved_at = NULL, scope_approved_by = NULL, scope_notes = NULL WHERE id = ?`)
    .run(id(projectId, 'project'));
  return true;
}

export async function listProjectsBasic() {
  return getDb().prepare(`SELECT id, name, scope, status FROM projects ORDER BY status = 'archived', name COLLATE NOCASE`).all();
}

/** Everything the project page and the portfolio need, rolled up from its tasks. */
function rollUp(project) {
  const db = getDb();
  const tasks = hydrateTasks(getTaskRows(`project_id = ?`, [project.id]));
  const ownTags = entryTags('project', project.id);
  const projectImpacts = db.prepare(`SELECT * FROM impacts WHERE project_id = ? ORDER BY created_at`).all(project.id);
  const projectArtifacts = db.prepare(`SELECT * FROM artifacts WHERE project_id = ? ORDER BY date, created_at`).all(project.id);
  const witnesses = witnessesFor({ taskIds: tasks.map((t) => t.id), projectId: project.id });

  const tagCounts = new Map();
  for (const t of ownTags) tagCounts.set(t.key, (tagCounts.get(t.key) || 0) + 1);
  for (const t of tasks.filter(isEvidence)) {
    for (const k of effectiveTagKeys(t)) tagCounts.set(k, (tagCounts.get(k) || 0) + 1);
  }
  const people = new Map();
  for (const w of witnesses) {
    const p = people.get(w.person_id) || { id: w.person_id, name: w.name, level: w.level, team: w.team, roles: new Set(), count: 0 };
    p.roles.add(w.role);
    p.count++;
    people.set(w.person_id, p);
  }
  const impacts = [...projectImpacts, ...tasks.flatMap((t) => t.impacts.map((i) => ({ ...i, task_title: t.title })))];
  const artifacts = [...projectArtifacts, ...tasks.flatMap((t) => t.artifacts.map((a) => ({ ...a, task_title: t.title })))];
  return {
    ...project,
    ownTags,
    tasks,
    projectImpacts,
    projectArtifacts,
    projectWitnesses: witnesses.filter((w) => w.project_id === project.id),
    impacts,
    artifacts,
    tagCounts: Object.fromEntries(tagCounts),
    people: [...people.values()].map((p) => ({ ...p, roles: [...p.roles] })),
  };
}

export async function getProject(projectId) {
  const p = getDb().prepare(`SELECT * FROM projects WHERE id = ?`).get(id(projectId, 'project'));
  return p ? rollUp(p) : null;
}

/** F12 portfolio: one row per project plus coverage across all of them. */
export async function getPortfolio({ includeArchived = false } = {}) {
  const db = getDb();
  const projects = db
    .prepare(`SELECT * FROM projects ${includeArchived ? '' : `WHERE status != 'archived'`} ORDER BY status = 'done', start_date DESC, name`)
    .all();
  const l6 = db.prepare(`SELECT key FROM tags WHERE type = 'l6'`).all().map((t) => t.key);
  const rows = projects.map((p) => {
    const r = rollUp(p);
    return {
      id: p.id,
      name: p.name,
      scope: p.scope,
      status: p.status,
      start_date: p.start_date,
      end_date: p.end_date,
      scope_approved_at: p.scope_approved_at,
      taskCount: r.tasks.length,
      winCount: r.tasks.filter((t) => t.status === 'win').length,
      impactCount: r.impacts.length,
      dims: l6.filter((k) => r.tagCounts[k]),
      lps: Object.keys(r.tagCounts).filter((k) => !l6.includes(k)),
      people: r.people,
      artifactCount: r.artifacts.length,
    };
  });
  const allDims = new Set(rows.flatMap((r) => r.dims));
  const allLps = new Set(rows.flatMap((r) => r.lps));
  const allPeople = new Map(rows.flatMap((r) => r.people.map((p) => [p.id, p])));
  const unassigned = getTaskRows(`project_id IS NULL`).length;
  return {
    rows,
    total: {
      impactCount: rows.reduce((a, r) => a + r.impactCount, 0),
      artifactCount: rows.reduce((a, r) => a + r.artifactCount, 0),
      taskCount: rows.reduce((a, r) => a + r.taskCount, 0),
      dims: [...allDims],
      lps: [...allLps],
      people: [...allPeople.values()],
    },
    l6Count: l6.length,
    unassigned,
  };
}
