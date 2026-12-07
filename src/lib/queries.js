// Server-only read helpers shared by several server actions.
import { getDb } from './db';

function placeholders(n) {
  return Array(n).fill('?').join(',');
}

function groupBy(rows, key) {
  const m = new Map();
  for (const r of rows) {
    const k = r[key];
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return m;
}

export function parseLessons(text) {
  if (!text) return null;
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object') return v;
  } catch {}
  return { what: text, cause: '', change: '' };
}

/** Attach project, impacts, tags, witnesses, artifacts and kudos to task rows. */
export function hydrateTasks(tasks) {
  if (!tasks.length) return [];
  const db = getDb();
  const ids = tasks.map((t) => t.id);
  const ph = placeholders(ids.length);

  const impacts = groupBy(db.prepare(`SELECT * FROM impacts WHERE task_id IN (${ph}) ORDER BY created_at`).all(...ids), 'task_id');
  const tags = groupBy(
    db
      .prepare(
        `SELECT et.entry_id, t.id, t.key, t.label, t.type, t.is_differentiator FROM entry_tags et
         JOIN tags t ON t.id = et.tag_id WHERE et.entry_type = 'task' AND et.entry_id IN (${ph}) ORDER BY t.type, t.sort`
      )
      .all(...ids),
    'entry_id'
  );
  const witnesses = groupBy(
    db
      .prepare(
        `SELECT w.id, w.task_id, w.role, p.id AS person_id, p.name, p.level, p.team FROM witnesses w
         JOIN people p ON p.id = w.person_id WHERE w.task_id IN (${ph}) ORDER BY w.created_at`
      )
      .all(...ids),
    'task_id'
  );
  const artifacts = groupBy(db.prepare(`SELECT * FROM artifacts WHERE task_id IN (${ph}) ORDER BY date, created_at`).all(...ids), 'task_id');
  const kudos = groupBy(
    db
      .prepare(
        `SELECT k.*, p.name AS person_name FROM kudos k JOIN people p ON p.id = k.person_id
         WHERE k.task_id IN (${ph}) ORDER BY k.date`
      )
      .all(...ids),
    'task_id'
  );
  const projectIds = [...new Set(tasks.map((t) => t.project_id).filter(Boolean))];
  const projects = new Map(
    projectIds.length
      ? db.prepare(`SELECT id, name, scope, status FROM projects WHERE id IN (${placeholders(projectIds.length)})`).all(...projectIds).map((p) => [p.id, p])
      : []
  );

  return tasks.map((t) => ({
    ...t,
    lessons: parseLessons(t.lessons),
    project: t.project_id ? projects.get(t.project_id) || null : null,
    impacts: impacts.get(t.id) || [],
    tags: tags.get(t.id) || [],
    witnesses: witnesses.get(t.id) || [],
    artifacts: artifacts.get(t.id) || [],
    kudos: kudos.get(t.id) || [],
  }));
}

export function getTaskRows(where = '1=1', params = []) {
  return getDb()
    .prepare(`SELECT * FROM tasks WHERE deleted_at IS NULL AND (${where}) ORDER BY created_at ASC`)
    .all(...params);
}

export function entryTags(entryType, entryId) {
  return getDb()
    .prepare(
      `SELECT t.* FROM entry_tags et JOIN tags t ON t.id = et.tag_id
       WHERE et.entry_type = ? AND et.entry_id = ? ORDER BY t.type, t.sort`
    )
    .all(entryType, entryId);
}

/** Witness rows (with people) for tasks or a project. */
export function witnessesFor({ taskIds = [], projectId = null }) {
  const db = getDb();
  const out = [];
  if (taskIds.length) {
    out.push(
      ...db
        .prepare(
          `SELECT w.*, p.name, p.level, p.team, p.role AS person_role FROM witnesses w JOIN people p ON p.id = w.person_id
           WHERE w.task_id IN (${placeholders(taskIds.length)})`
        )
        .all(...taskIds)
    );
  }
  if (projectId) {
    out.push(
      ...db
        .prepare(
          `SELECT w.*, p.name, p.level, p.team, p.role AS person_role FROM witnesses w JOIN people p ON p.id = w.person_id
           WHERE w.project_id = ?`
        )
        .all(projectId)
    );
  }
  return out;
}

export { placeholders, groupBy };
