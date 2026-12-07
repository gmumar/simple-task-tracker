'use server';

import { addWeeks, addDays, format } from 'date-fns';
import { getDb, uid } from '@/lib/db';
import { hydrateTasks, getTaskRows, placeholders } from '@/lib/queries';
import { parseQuickAdd, matchByName, matchTag, nameFromToken } from '@/lib/quickadd';
import { STATUSES, KINDS, OPEN_STATUSES, SENIOR_KINDS, toDate } from '@/lib/constants';
import { oneOf, str, id, optionalId, dateStr } from '@/lib/validate';
import { addImpact, deleteImpact, setTags, addWitness, deleteWitness, addArtifact, deleteArtifact } from './entries';
import { createPerson } from './people';
import { createProject } from './projects';

function weekBounds(weekStart) {
  const ws = dateStr(weekStart, 'week');
  const start = new Date(`${ws}T00:00:00`);
  return { ws, startMs: start.getTime(), endMs: addWeeks(start, 1).getTime() };
}

export async function getTasksForWeek(weekStart) {
  const { startMs, endMs } = weekBounds(weekStart);
  const rows = getTaskRows(
    `(status IN ('open', 'in-progress') AND created_at < ?)
     OR (status NOT IN ('open', 'in-progress') AND closed_date >= ? AND closed_date < ?)`,
    [endMs, startMs, endMs]
  );
  return hydrateTasks(rows);
}

export async function getTask(taskId) {
  const row = getDb().prepare(`SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL`).get(id(taskId, 'task'));
  if (!row) return null;
  return hydrateTasks([row])[0];
}

/** Created time for an entry logged while viewing a given week. */
function createdAtForWeek(ws) {
  const now = Date.now();
  if (!ws) return now;
  const { startMs, endMs } = weekBounds(ws);
  if (now >= startMs && now < endMs) return now;
  return startMs + 12 * 3600000; // Monday noon of the viewed week
}

function insertTask(db, { title, description, status, kind, projectId, weekStart, createdAt }) {
  const taskId = uid();
  const closed = OPEN_STATUSES.includes(status) ? null : createdAt;
  db.prepare(
    `INSERT INTO tasks (id, title, description, status, week_start, created_at, closed_date, project_id, kind)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(taskId, title, description, status, weekStart || format(new Date(createdAt), 'yyyy-MM-dd'), createdAt, closed, projectId, kind);
  return taskId;
}

export async function addTask({ title, description, weekStart, kind = 'delivery', projectId = null }) {
  const db = getDb();
  const k = oneOf(kind, KINDS, 'kind');
  const createdAt = createdAtForWeek(weekStart);
  const taskId = insertTask(db, {
    title: str(title, 'Title', { required: true, max: 500 }),
    description: str(description, 'Details'),
    status: SENIOR_KINDS.includes(k) ? 'complete' : 'open',
    kind: k,
    projectId: optionalId(projectId, 'project'),
    weekStart,
    createdAt,
  });
  return { id: taskId };
}

/**
 * Quick-add bar. Parses the inline syntax, creates new projects/people on the fly,
 * and saves the task with its tags, witnesses and impact in one transaction.
 */
export async function quickAddTask(text, weekStart) {
  const parsed = parseQuickAdd(text);
  if (parsed.errors.length) return { ok: false, errors: parsed.errors };
  const db = getDb();
  const notes = [];

  const result = db.transaction(() => {
    let projectId = null;
    if (parsed.project) {
      const projects = db.prepare(`SELECT id, name FROM projects WHERE status != 'archived'`).all();
      const match = matchByName(parsed.project, projects);
      if (match) projectId = match.id;
      else {
        projectId = uid();
        const name = nameFromToken(parsed.project);
        db.prepare(`INSERT INTO projects (id, name, scope, status, start_date, created_at) VALUES (?, ?, 'team', 'active', ?, ?)`).run(
          projectId,
          name,
          format(new Date(), 'yyyy-MM-dd'),
          Date.now()
        );
        notes.push(`New project “${name}”`);
      }
    }

    const kind = parsed.kind || 'delivery';
    let status = parsed.status || (SENIOR_KINDS.includes(kind) ? 'complete' : 'open');
    const createdAt = createdAtForWeek(weekStart);
    const taskId = insertTask(db, {
      title: parsed.title.slice(0, 500),
      description: parsed.description,
      status,
      kind,
      projectId,
      weekStart,
      createdAt,
    });

    if (parsed.tags.length) {
      const tags = db.prepare(`SELECT id, key, label FROM tags`).all();
      for (const t of parsed.tags) {
        const tag = matchTag(t, tags);
        if (!tag) notes.push(`Unknown tag “+${t}” skipped`);
        else db.prepare(`INSERT OR IGNORE INTO entry_tags (entry_type, entry_id, tag_id) VALUES ('task', ?, ?)`).run(taskId, tag.id);
      }
    }

    if (parsed.people.length) {
      const people = db.prepare(`SELECT id, name FROM people`).all();
      for (const p of parsed.people) {
        let person = matchByName(p, people);
        if (!person) {
          person = { id: uid(), name: nameFromToken(p) };
          db.prepare(`INSERT INTO people (id, name, created_at) VALUES (?, ?, ?)`).run(person.id, person.name, Date.now());
          people.push(person);
          notes.push(`New person “${person.name}” (add their level on People)`);
        }
        db.prepare(`INSERT INTO witnesses (id, task_id, person_id, role, created_at) VALUES (?, ?, ?, 'stakeholder', ?)`).run(
          uid(),
          taskId,
          person.id,
          Date.now()
        );
      }
    }

    if (parsed.impact) {
      const i = parsed.impact;
      const closed = !OPEN_STATUSES.includes(status);
      db.prepare(
        `INSERT INTO impacts (id, task_id, metric, unit, baseline, result, direction, measured_at, remeasure_due, confidence, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'measured', ?)`
      ).run(
        uid(),
        taskId,
        i.metric,
        i.unit,
        i.baseline,
        i.result,
        i.direction,
        format(new Date(), 'yyyy-MM-dd'),
        closed ? format(addDays(new Date(createdAt), 30), 'yyyy-MM-dd') : null,
        Date.now()
      );
    }
    return taskId;
  })();

  return { ok: true, id: result, notes };
}

export async function updateTask(taskId, fields) {
  const db = getDb();
  const tid = id(taskId, 'task');
  const sets = [];
  const vals = [];
  const set = (col, v) => {
    sets.push(`${col} = ?`);
    vals.push(v);
  };
  if ('title' in fields) set('title', str(fields.title, 'Title', { required: true, max: 500 }));
  if ('description' in fields) set('description', str(fields.description, 'Details'));
  if ('situation' in fields) set('situation', str(fields.situation, 'Situation'));
  if ('action' in fields) set('action', str(fields.action, 'Action'));
  if ('result' in fields) set('result', str(fields.result, 'Result'));
  if ('kind' in fields) set('kind', oneOf(fields.kind, KINDS, 'kind'));
  if ('projectId' in fields) set('project_id', optionalId(fields.projectId, 'project'));
  if ('lessons' in fields) {
    const l = fields.lessons;
    const clean = l
      ? { what: str(l.what, 'What happened') || '', cause: str(l.cause, 'Root cause') || '', change: str(l.change, 'What changed') || '' }
      : null;
    set('lessons', clean && (clean.what || clean.cause || clean.change) ? JSON.stringify(clean) : null);
  }
  if ('startDate' in fields) {
    const d = dateStr(fields.startDate, 'start date');
    if (d) {
      const row = db.prepare(`SELECT created_at FROM tasks WHERE id = ?`).get(tid);
      const original = new Date(row.created_at);
      const next = toDate(d);
      next.setHours(original.getHours(), original.getMinutes(), original.getSeconds(), original.getMilliseconds());
      set('created_at', next.getTime());
    }
  }
  if (!sets.length) return true;
  db.prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`).run(...vals, tid);
  return true;
}

/**
 * B1: closed_date is set only for closing statuses and cleared for open / in-progress.
 * Returns which follow-up prompt the UI should show.
 */
export async function updateTaskStatus(taskId, status) {
  const db = getDb();
  const tid = id(taskId, 'task');
  oneOf(status, STATUSES, 'status');
  const row = db.prepare(`SELECT status, closed_date, kind FROM tasks WHERE id = ? AND deleted_at IS NULL`).get(tid);
  if (!row) throw new Error('Task not found.');

  const isOpen = OPEN_STATUSES.includes(status);
  const wasOpen = OPEN_STATUSES.includes(row.status);
  // Keep the original close time when moving between closed statuses.
  const closedDate = isOpen ? null : wasOpen || !row.closed_date ? Date.now() : row.closed_date;
  db.prepare(`UPDATE tasks SET status = ?, closed_date = ?, needs_impact = CASE WHEN ? THEN 0 ELSE needs_impact END WHERE id = ?`).run(
    status,
    closedDate,
    isOpen ? 1 : 0,
    tid
  );

  // Only Wins nag for impact (Complete is everyday work). The nudge is a toast, and the flag is set
  // straight away so a Win with no number shows up on the L6 page until an impact or beneficiary is added.
  let prompt = null;
  if (status === 'win' && !SENIOR_KINDS.includes(row.kind)) {
    const hasImpact = db.prepare(`SELECT 1 FROM impacts WHERE task_id = ? LIMIT 1`).get(tid);
    const hasBeneficiary = db.prepare(`SELECT 1 FROM witnesses WHERE task_id = ? AND role = 'beneficiary' LIMIT 1`).get(tid);
    if (!hasImpact && !hasBeneficiary) {
      prompt = 'impact';
      db.prepare(`UPDATE tasks SET needs_impact = 1 WHERE id = ?`).run(tid);
    }
  }
  if (status === 'lose') prompt = 'lessons';
  return { prompt };
}

/** F2: the impact prompt was skipped, so flag the task. */
export async function flagNeedsImpact(taskId, flag = true) {
  getDb().prepare(`UPDATE tasks SET needs_impact = ? WHERE id = ?`).run(flag ? 1 : 0, id(taskId, 'task'));
  return true;
}

/** Soft delete so the UI can offer undo. Purged after a day. */
export async function deleteTask(taskId) {
  getDb().prepare(`UPDATE tasks SET deleted_at = ? WHERE id = ?`).run(Date.now(), id(taskId, 'task'));
  return true;
}

export async function restoreTask(taskId) {
  getDb().prepare(`UPDATE tasks SET deleted_at = NULL WHERE id = ?`).run(id(taskId, 'task'));
  return true;
}

export async function searchTasks(query, limit = 20) {
  const q = `%${String(query || '').trim()}%`;
  const rows = getDb()
    .prepare(
      `SELECT t.id, t.title, t.status, t.created_at, t.closed_date, p.name AS project_name FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       WHERE t.deleted_at IS NULL AND (t.title LIKE ? OR t.description LIKE ?)
       ORDER BY COALESCE(t.closed_date, t.created_at) DESC LIMIT ?`
    )
    .all(q, q, Math.min(Number(limit) || 20, 100));
  return rows;
}

export async function getTasksByIds(ids) {
  if (!Array.isArray(ids) || !ids.length) return [];
  ids.forEach((x) => id(x, 'task'));
  const rows = getTaskRows(`id IN (${placeholders(ids.length)})`, ids);
  return hydrateTasks(rows);
}

export async function getWeekNotes(weekStart) {
  const { ws } = weekBounds(weekStart);
  return getDb().prepare(`SELECT * FROM week_notes WHERE week_start = ?`).get(ws) || { week_start: ws, blockers: '', asks: '' };
}

export async function saveWeekNotes(weekStart, { blockers, asks }) {
  const { ws } = weekBounds(weekStart);
  getDb()
    .prepare(
      `INSERT INTO week_notes (week_start, blockers, asks) VALUES (?, ?, ?)
       ON CONFLICT(week_start) DO UPDATE SET blockers = excluded.blockers, asks = excluded.asks`
    )
    .run(ws, str(blockers, 'Blockers'), str(asks, 'Asks'));
  return true;
}

/**
 * The task modal saves everything with one button: the task itself plus any
 * project, impact, people, tags and links added or removed in the form.
 */
export async function saveTaskForm(taskId, form) {
  let projectId = form.projectId || null;
  if (form.newProject && String(form.newProject).trim()) projectId = (await createProject({ name: form.newProject })).id;

  const extra = {};
  for (const k of ['situation', 'action', 'result', 'lessons']) if (k in form) extra[k] = form[k];

  let tid = taskId;
  if (tid) {
    await updateTask(tid, {
      title: form.title,
      description: form.description,
      projectId,
      ...(form.kind ? { kind: form.kind } : {}),
      ...(form.startDate ? { startDate: form.startDate } : {}),
      ...extra,
    });
  } else {
    tid = (await addTask({ title: form.title, description: form.description, weekStart: form.weekStart, kind: form.kind || 'delivery', projectId })).id;
    if (Object.keys(extra).length) await updateTask(tid, extra);
  }

  if (Array.isArray(form.tagIds)) await setTags('task', tid, form.tagIds);
  for (const x of form.removeImpacts || []) await deleteImpact(x);
  for (const i of form.addImpacts || []) await addImpact({ ...i, taskId: tid });
  for (const x of form.removeWitnesses || []) await deleteWitness(x);
  for (const w of form.addWitnesses || []) {
    const personId = w.personId || (await createPerson({ name: w.name, level: w.level })).id;
    await addWitness({ taskId: tid, personId, role: w.role });
  }
  for (const x of form.removeArtifacts || []) await deleteArtifact(x);
  for (const a of form.addArtifacts || []) await addArtifact({ ...a, taskId: tid });
  return { id: tid };
}
