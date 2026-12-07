'use server';

import { addDays, format, startOfWeek, subWeeks, addWeeks } from 'date-fns';
import { getDb } from '@/lib/db';
import { hydrateTasks, getTaskRows, placeholders } from '@/lib/queries';
import { effectiveTagKeys, isEvidence, evidenceTime } from '@/lib/evidence';
import { lastQuarters, quarterKey, isL6Plus, SUPPORTER_TARGET, WRITING_TYPES, toDate } from '@/lib/constants';
import { num, str } from '@/lib/validate';

const DAY = 86400000;

function evidenceTasks(fromMs = 0, toMs = Number.MAX_SAFE_INTEGER) {
  const rows = getTaskRows(
    `status != 'cancelled' AND (
       (status IN ('open','in-progress') AND created_at BETWEEN ? AND ?)
       OR (status NOT IN ('open','in-progress') AND COALESCE(closed_date, created_at) BETWEEN ? AND ?))`,
    [fromMs, toMs, fromMs, toMs]
  );
  return hydrateTasks(rows);
}

function projectsWithTags() {
  const db = getDb();
  const projects = db.prepare(`SELECT * FROM projects WHERE status != 'archived'`).all();
  if (!projects.length) return [];
  const tags = db
    .prepare(
      `SELECT et.entry_id, t.key FROM entry_tags et JOIN tags t ON t.id = et.tag_id
       WHERE et.entry_type = 'project' AND et.entry_id IN (${placeholders(projects.length)})`
    )
    .all(...projects.map((p) => p.id));
  return projects.map((p) => ({
    ...p,
    tagKeys: new Set(tags.filter((t) => t.entry_id === p.id).map((t) => t.key)),
    time: p.start_date ? toDate(p.start_date).getTime() : p.created_at,
  }));
}

function quarterRange(quarters) {
  const [fy, fq] = quarters[0].split('-Q').map(Number);
  const from = new Date(fy, (fq - 1) * 3, 1).getTime();
  return { from, to: Date.now() + DAY };
}

/** F3 gap view: evidence counts per tag per quarter. */
export async function getGapView(nQuarters = 4) {
  const db = getDb();
  const quarters = lastQuarters(Math.min(Math.max(Number(nQuarters) || 4, 1), 8));
  const { from, to } = quarterRange(quarters);
  const tags = db.prepare(`SELECT * FROM tags ORDER BY type DESC, is_differentiator DESC, sort`).all();
  const counts = Object.fromEntries(tags.map((t) => [t.key, Object.fromEntries(quarters.map((q) => [q, 0]))]));

  for (const t of evidenceTasks(from, to)) {
    const q = quarterKey(evidenceTime(t));
    for (const k of effectiveTagKeys(t)) if (counts[k] && q in counts[k]) counts[k][q]++;
  }
  for (const p of projectsWithTags()) {
    const q = quarterKey(p.time);
    for (const k of p.tagKeys) if (counts[k] && q in counts[k]) counts[k][q]++;
  }
  const row = (t) => ({ key: t.key, label: t.label, diff: !!t.is_differentiator, counts: counts[t.key] });
  return {
    quarters,
    current: quarterKey(new Date()),
    l6: tags.filter((t) => t.type === 'l6').map(row),
    lp: tags.filter((t) => t.type === 'lp').map(row),
  };
}

/** Entries behind one gap-view cell. */
export async function getGapEntries(tagKey, quarter) {
  const key = str(tagKey, 'tag', { required: true, max: 60 });
  const q = str(quarter, 'quarter', { required: true, max: 10 });
  const m = /^(\d{4})-Q([1-4])$/.exec(q);
  if (!m) throw new Error('Invalid quarter.');
  const from = new Date(Number(m[1]), (Number(m[2]) - 1) * 3, 1).getTime();
  const to = new Date(Number(m[1]), Number(m[2]) * 3, 1).getTime() - 1;
  const tasks = evidenceTasks(from, to).filter((t) => effectiveTagKeys(t).has(key) && quarterKey(evidenceTime(t)) === q);
  const projects = projectsWithTags()
    .filter((p) => p.tagKeys.has(key) && quarterKey(p.time) === q)
    .map(({ tagKeys, ...p }) => p);
  return { tasks, projects };
}

/** F4 supporter meter. */
function supporterData() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.level, p.team, p.role,
         SUM(CASE WHEN t.status = 'win' AND t.deleted_at IS NULL THEN 1 ELSE 0 END) AS wins,
         SUM(CASE WHEN w.project_id IS NOT NULL THEN 1 ELSE 0 END) AS projects
       FROM people p JOIN witnesses w ON w.person_id = p.id LEFT JOIN tasks t ON t.id = w.task_id
       GROUP BY p.id`
    )
    .all();
  const lastSeen = new Map(
    db
      .prepare(
        `SELECT person_id, MAX(x) AS last FROM (
           SELECT w.person_id, COALESCE(t.closed_date, t.created_at) AS x FROM witnesses w JOIN tasks t ON t.id = w.task_id WHERE t.deleted_at IS NULL
           UNION ALL SELECT person_id, created_at FROM witnesses
           UNION ALL SELECT person_id, CAST(strftime('%s', date, 'utc') AS INTEGER) * 1000 FROM kudos
         ) GROUP BY person_id`
      )
      .all()
      .map((r) => [r.person_id, r.last])
  );
  const supporters = rows
    .filter((p) => isL6Plus(p.level) && (p.wins > 0 || p.projects > 0))
    .map((p) => ({ ...p, last_seen: lastSeen.get(p.id) || null }));
  const teams = [...new Set(supporters.map((s) => s.team).filter(Boolean))];
  const cutoff = Date.now() - 90 * DAY;
  return {
    count: supporters.length,
    target: SUPPORTER_TARGET,
    teams,
    supporters,
    stale: supporters.filter((s) => !s.last_seen || s.last_seen < cutoff),
  };
}

export async function getSupporterMeter() {
  return supporterData();
}

function remeasuresDue(withinDays = 7) {
  const limit = format(addDays(new Date(), withinDays), 'yyyy-MM-dd');
  return getDb()
    .prepare(
      `SELECT i.*, t.title AS task_title, p.name AS project_name FROM impacts i
       LEFT JOIN tasks t ON t.id = i.task_id LEFT JOIN projects p ON p.id = i.project_id
       WHERE i.remeasure_due IS NOT NULL AND i.remeasure_due <= ? AND (t.id IS NULL OR t.deleted_at IS NULL)
       ORDER BY i.remeasure_due`
    )
    .all(limit);
}

function flags() {
  const db = getDb();
  const needsImpact = db
    .prepare(
      `SELECT t.id, t.title, t.status, t.closed_date FROM tasks t
       WHERE t.deleted_at IS NULL AND t.needs_impact = 1 AND t.status IN ('win', 'complete')
         AND NOT EXISTS (SELECT 1 FROM impacts i WHERE i.task_id = t.id)
       ORDER BY t.closed_date DESC`
    )
    .all();
  const winsNoWitness = db
    .prepare(
      `SELECT t.id, t.title, t.closed_date FROM tasks t
       WHERE t.deleted_at IS NULL AND t.status = 'win' AND NOT EXISTS (SELECT 1 FROM witnesses w WHERE w.task_id = t.id)
       ORDER BY t.closed_date DESC`
    )
    .all();
  const scopeNotApproved = db
    .prepare(`SELECT id, name, scope, status FROM projects WHERE status IN ('planned', 'active') AND scope_approved_at IS NULL ORDER BY name`)
    .all();
  return { needsImpact, winsNoWitness, scopeNotApproved };
}

function setupCounts() {
  const db = getDb();
  const one = (sql) => db.prepare(sql).get().n;
  return {
    projects: one(`SELECT COUNT(*) AS n FROM projects WHERE status != 'archived'`),
    approved: one(`SELECT COUNT(*) AS n FROM projects WHERE scope_approved_at IS NOT NULL`),
    peopleWithLevel: one(`SELECT COUNT(*) AS n FROM people WHERE level IS NOT NULL AND level != ''`),
    tagged: one(`SELECT COUNT(*) AS n FROM entry_tags`),
    impacts: one(`SELECT COUNT(*) AS n FROM impacts`),
  };
}

export async function getDashboard() {
  const gap = await getGapView(4);
  return {
    setup: setupCounts(),
    supporters: supporterData(),
    gap,
    remeasures: remeasuresDue(7),
    flags: flags(),
    today: format(new Date(), 'yyyy-MM-dd'),
  };
}

/** The one-line L6 summary under the week title. */
export async function getPulse() {
  const gap = await getGapView(1);
  const f = flags();
  const s = supporterData();
  const remeasures = remeasuresDue(7);
  const overdue = remeasuresDue(0).length;
  return {
    supporters: s.count,
    target: s.target,
    dims: gap.l6.filter((r) => r.counts[gap.current] > 0).length,
    dimsTotal: gap.l6.length,
    quarter: gap.current,
    toFix: f.needsImpact.length + f.winsNoWitness.length + f.scopeNotApproved.length + remeasures.length,
    remeasuresDue: overdue,
  };
}

/** F14: what the launch banner should nag about. */
export async function getReminders() {
  const f = flags();
  const due = remeasuresDue(0);
  const s = supporterData();
  return {
    remeasuresDue: due.length,
    winsNoWitness: f.winsNoWitness.length,
    scopeNotApproved: f.scopeNotApproved.length,
    staleSupporters: s.stale.map((x) => x.name),
  };
}

/** Wins and impacts logged per week, for the Evidence page trend. */
export async function getWeeklyTrend(weeks = 12) {
  const db = getDb();
  const n = Math.min(Math.max(Number(weeks) || 12, 4), 52);
  const thisWeek = startOfWeek(new Date(), { weekStartsOn: 1 });
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const s = subWeeks(thisWeek, i);
    const e = addWeeks(s, 1);
    out.push({
      week: format(s, 'yyyy-MM-dd'),
      label: format(s, 'MMM d'),
      wins: db
        .prepare(`SELECT COUNT(*) AS n FROM tasks WHERE deleted_at IS NULL AND status = 'win' AND closed_date >= ? AND closed_date < ?`)
        .get(s.getTime(), e.getTime()).n,
      impacts: db.prepare(`SELECT COUNT(*) AS n FROM impacts WHERE created_at >= ? AND created_at < ?`).get(s.getTime(), e.getTime()).n,
    });
  }
  return out;
}

/**
 * Status counts for a range. B3: the client sends local-time millisecond bounds,
 * so no date-only string is ever parsed as UTC.
 */
export async function getStats(startMs, endMs) {
  const start = num(startMs, 'start');
  const end = num(endMs, 'end');
  const db = getDb();
  const tasks = db
    .prepare(
      `SELECT id, title, description, status, closed_date FROM tasks
       WHERE deleted_at IS NULL AND closed_date BETWEEN ? AND ? ORDER BY closed_date DESC`
    )
    .all(start, end);
  const totalCreated = db.prepare(`SELECT COUNT(*) AS count FROM tasks WHERE deleted_at IS NULL AND created_at BETWEEN ? AND ?`).get(start, end).count;
  const stats = { win: { count: 0, tasks: [] }, lose: { count: 0, tasks: [] }, cancelled: { count: 0, tasks: [] }, complete: { count: 0, tasks: [] }, totalCreated };
  // Impacts ride along so the review bullets can include the numbers.
  if (tasks.length) {
    const impacts = db
      .prepare(`SELECT * FROM impacts WHERE task_id IN (${placeholders(tasks.length)}) ORDER BY created_at`)
      .all(...tasks.map((t) => t.id));
    for (const t of tasks) t.impacts = impacts.filter((i) => i.task_id === t.id);
  }
  for (const t of tasks) {
    if (stats[t.status]?.tasks) {
      stats[t.status].count++;
      stats[t.status].tasks.push(t);
    }
  }
  return stats;
}

/** F13 writing log. */
export async function getWritingLog(nQuarters = 4) {
  const quarters = lastQuarters(Math.min(Math.max(Number(nQuarters) || 4, 1), 8));
  const artifacts = getDb()
    .prepare(
      `SELECT a.*, t.title AS task_title, p.name AS project_name FROM artifacts a
       LEFT JOIN tasks t ON t.id = a.task_id LEFT JOIN projects p ON p.id = COALESCE(a.project_id, t.project_id)
       WHERE a.type IN (${placeholders(WRITING_TYPES.length)}) AND (t.id IS NULL OR t.deleted_at IS NULL)
       ORDER BY COALESCE(a.date, date(a.created_at / 1000, 'unixepoch', 'localtime')) DESC`
    )
    .all(...WRITING_TYPES);
  const counts = { author: Object.fromEntries(quarters.map((q) => [q, 0])), reviewer: Object.fromEntries(quarters.map((q) => [q, 0])) };
  for (const a of artifacts) {
    const q = quarterKey(a.date || a.created_at);
    if (counts[a.my_role] && q in counts[a.my_role]) counts[a.my_role][q]++;
  }
  return { quarters, counts, artifacts };
}
