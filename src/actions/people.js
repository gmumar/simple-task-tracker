'use server';

import { format } from 'date-fns';
import { getDb, uid } from '@/lib/db';
import { RELATIONSHIPS } from '@/lib/constants';
import { optionalOneOf, str, dateStr, url, id, optionalId } from '@/lib/validate';

function personFields(f) {
  return {
    name: str(f.name, 'Name', { required: true, max: 200 }),
    role: str(f.role, 'Role', { max: 200 }),
    level: str(f.level, 'Level', { max: 40 }),
    team: str(f.team, 'Team', { max: 200 }),
    relationship: optionalOneOf(f.relationship, RELATIONSHIPS, 'relationship'),
    notes: str(f.notes, 'Notes'),
  };
}

export async function createPerson(fields) {
  const v = personFields(fields);
  const pid = uid();
  getDb()
    .prepare(`INSERT INTO people (id, name, role, level, team, relationship, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(pid, v.name, v.role, v.level, v.team, v.relationship, v.notes, Date.now());
  return { id: pid };
}

export async function updatePerson(personId, fields) {
  const v = personFields(fields);
  getDb()
    .prepare(`UPDATE people SET name = ?, role = ?, level = ?, team = ?, relationship = ?, notes = ? WHERE id = ?`)
    .run(v.name, v.role, v.level, v.team, v.relationship, v.notes, id(personId, 'person'));
  return true;
}

export async function deletePerson(personId) {
  getDb().prepare(`DELETE FROM people WHERE id = ?`).run(id(personId, 'person'));
  return true;
}

/** People with how often and how recently they saw the work. */
export async function listPeople() {
  return getDb()
    .prepare(
      `SELECT p.*,
         (SELECT COUNT(*) FROM witnesses w LEFT JOIN tasks t ON t.id = w.task_id
            WHERE w.person_id = p.id AND (w.project_id IS NOT NULL OR t.deleted_at IS NULL)) AS witnessed,
         (SELECT COUNT(*) FROM kudos k WHERE k.person_id = p.id) AS kudos_count,
         (SELECT MAX(x) FROM (
            SELECT COALESCE(t.closed_date, t.created_at) AS x FROM witnesses w JOIN tasks t ON t.id = w.task_id
              WHERE w.person_id = p.id AND t.deleted_at IS NULL
            UNION ALL SELECT w.created_at FROM witnesses w WHERE w.person_id = p.id
            UNION ALL SELECT CAST(strftime('%s', k.date, 'utc') AS INTEGER) * 1000 FROM kudos k WHERE k.person_id = p.id
         )) AS last_seen
       FROM people p ORDER BY p.name COLLATE NOCASE`
    )
    .all();
}

export async function getPerson(personId) {
  const db = getDb();
  const pid = id(personId, 'person');
  const person = db.prepare(`SELECT * FROM people WHERE id = ?`).get(pid);
  if (!person) return null;
  const tasks = db
    .prepare(
      `SELECT w.id AS witness_id, w.role, t.id, t.title, t.status, t.kind, t.created_at, t.closed_date, p.name AS project_name
       FROM witnesses w JOIN tasks t ON t.id = w.task_id LEFT JOIN projects p ON p.id = t.project_id
       WHERE w.person_id = ? AND t.deleted_at IS NULL ORDER BY COALESCE(t.closed_date, t.created_at) DESC`
    )
    .all(pid);
  const projects = db
    .prepare(
      `SELECT w.id AS witness_id, w.role, p.id, p.name, p.scope, p.status FROM witnesses w JOIN projects p ON p.id = w.project_id
       WHERE w.person_id = ? ORDER BY p.name`
    )
    .all(pid);
  const kudos = db
    .prepare(`SELECT k.*, t.title AS task_title FROM kudos k LEFT JOIN tasks t ON t.id = k.task_id WHERE k.person_id = ? ORDER BY k.date DESC`)
    .all(pid);
  return { ...person, tasks, projects, kudos };
}

/** F6 */
export async function addKudos(fields) {
  const kid = uid();
  getDb()
    .prepare(`INSERT INTO kudos (id, person_id, date, quote, source_url, task_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(
      kid,
      id(fields.personId, 'person'),
      dateStr(fields.date, 'date') || format(new Date(), 'yyyy-MM-dd'),
      str(fields.quote, 'Quote', { required: true }),
      url(fields.sourceUrl, 'source link'),
      optionalId(fields.taskId, 'task'),
      Date.now()
    );
  return { id: kid };
}

export async function deleteKudos(kudosId) {
  getDb().prepare(`DELETE FROM kudos WHERE id = ?`).run(id(kudosId, 'kudos'));
  return true;
}

export async function listKudos() {
  return getDb()
    .prepare(
      `SELECT k.*, p.name AS person_name, p.level, t.title AS task_title FROM kudos k
       JOIN people p ON p.id = k.person_id LEFT JOIN tasks t ON t.id = k.task_id ORDER BY k.date DESC, k.created_at DESC`
    )
    .all();
}
