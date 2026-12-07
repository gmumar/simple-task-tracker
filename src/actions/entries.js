'use server';

// Impacts, tags, witnesses and artifacts. Each attaches to exactly one task or project.

import { getDb, uid } from '@/lib/db';
import {
  IMPACT_DIRECTIONS,
  IMPACT_CONFIDENCE,
  WITNESS_ROLES,
  ARTIFACT_TYPES,
  ARTIFACT_ROLES,
} from '@/lib/constants';
import { oneOf, optionalOneOf, str, num, dateStr, url, id, entryRef } from '@/lib/validate';

function clearNeedsImpact(db, taskId) {
  if (taskId) db.prepare(`UPDATE tasks SET needs_impact = 0 WHERE id = ?`).run(taskId);
}

function impactFields(f) {
  return {
    metric: str(f.metric, 'Metric', { required: true, max: 200 }),
    unit: str(f.unit, 'Unit', { max: 40 }),
    baseline: num(f.baseline, 'baseline'),
    result: num(f.result, 'result'),
    direction: optionalOneOf(f.direction, IMPACT_DIRECTIONS, 'direction'),
    source_url: url(f.sourceUrl, 'source link'),
    measured_at: dateStr(f.measuredAt, 'measured date'),
    remeasure_due: dateStr(f.remeasureDue, 're-measure date'),
    confidence: oneOf(f.confidence || 'measured', IMPACT_CONFIDENCE, 'confidence'),
  };
}

export async function addImpact(fields) {
  const db = getDb();
  const { taskId, projectId } = entryRef(fields);
  const v = impactFields(fields);
  const iid = uid();
  db.prepare(
    `INSERT INTO impacts (id, task_id, project_id, metric, unit, baseline, result, direction, source_url, measured_at, remeasure_due, confidence, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(iid, taskId, projectId, v.metric, v.unit, v.baseline, v.result, v.direction, v.source_url, v.measured_at, v.remeasure_due, v.confidence, Date.now());
  clearNeedsImpact(db, taskId);
  return { id: iid };
}

export async function updateImpact(impactId, fields) {
  const v = impactFields(fields);
  getDb()
    .prepare(
      `UPDATE impacts SET metric = ?, unit = ?, baseline = ?, result = ?, direction = ?, source_url = ?, measured_at = ?, remeasure_due = ?, confidence = ?
       WHERE id = ?`
    )
    .run(v.metric, v.unit, v.baseline, v.result, v.direction, v.source_url, v.measured_at, v.remeasure_due, v.confidence, id(impactId, 'impact'));
  return true;
}

export async function deleteImpact(impactId) {
  getDb().prepare(`DELETE FROM impacts WHERE id = ?`).run(id(impactId, 'impact'));
  return true;
}

/** F2: re-measure done. Optionally record the new result. */
export async function markRemeasured(impactId, newResult) {
  const db = getDb();
  const iid = id(impactId, 'impact');
  const r = num(newResult, 'result');
  if (r !== null) {
    db.prepare(`UPDATE impacts SET result = ?, measured_at = date('now', 'localtime'), remeasure_due = NULL WHERE id = ?`).run(r, iid);
  } else {
    db.prepare(`UPDATE impacts SET remeasure_due = NULL WHERE id = ?`).run(iid);
  }
  return true;
}

export async function getAllTags() {
  return getDb().prepare(`SELECT * FROM tags ORDER BY type DESC, sort`).all();
}

export async function setTags(entryType, entryId, tagIds) {
  const db = getDb();
  oneOf(entryType, ['task', 'project'], 'entry type');
  const eid = id(entryId, 'entry');
  if (!Array.isArray(tagIds)) throw new Error('Invalid tags.');
  const valid = new Set(db.prepare(`SELECT id FROM tags`).all().map((t) => t.id));
  const ids = [...new Set(tagIds.map(Number))].filter((t) => valid.has(t));
  db.transaction(() => {
    db.prepare(`DELETE FROM entry_tags WHERE entry_type = ? AND entry_id = ?`).run(entryType, eid);
    const ins = db.prepare(`INSERT INTO entry_tags (entry_type, entry_id, tag_id) VALUES (?, ?, ?)`);
    ids.forEach((t) => ins.run(entryType, eid, t));
  })();
  return true;
}

export async function addWitness(fields) {
  const db = getDb();
  const { taskId, projectId } = entryRef(fields);
  const personId = id(fields.personId, 'person');
  const role = oneOf(fields.role || 'stakeholder', WITNESS_ROLES, 'role');
  const dup = db
    .prepare(`SELECT id FROM witnesses WHERE person_id = ? AND role = ? AND (task_id IS ? AND project_id IS ?)`)
    .get(personId, role, taskId, projectId);
  if (dup) return { id: dup.id };
  const wid = uid();
  db.prepare(`INSERT INTO witnesses (id, task_id, project_id, person_id, role, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
    wid,
    taskId,
    projectId,
    personId,
    role,
    Date.now()
  );
  if (role === 'beneficiary') clearNeedsImpact(db, taskId);
  return { id: wid };
}

export async function deleteWitness(witnessId) {
  getDb().prepare(`DELETE FROM witnesses WHERE id = ?`).run(id(witnessId, 'witness'));
  return true;
}

export async function addArtifact(fields) {
  const { taskId, projectId } = entryRef(fields);
  const aid = uid();
  getDb()
    .prepare(
      `INSERT INTO artifacts (id, task_id, project_id, type, title, url, my_role, date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      aid,
      taskId,
      projectId,
      oneOf(fields.type || 'other', ARTIFACT_TYPES, 'artifact type'),
      str(fields.title, 'Title', { required: true, max: 500 }),
      url(fields.url, 'link'),
      oneOf(fields.myRole || 'author', ARTIFACT_ROLES, 'role'),
      dateStr(fields.date, 'date'),
      Date.now()
    );
  return { id: aid };
}

export async function deleteArtifact(artifactId) {
  getDb().prepare(`DELETE FROM artifacts WHERE id = ?`).run(id(artifactId, 'artifact'));
  return true;
}
