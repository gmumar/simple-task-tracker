// Backend acceptance checks for the v2 spec, run against a throwaway database.
//   npm run test:acceptance
// Resolves the "@/..." alias so server modules can be imported directly.
import './alias.mjs';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-acceptance-'));
process.env.WORK_TRACKER_DB = path.join(dir, 'test.sqlite');
process.chdir(root);

// Seed a v1 (pre-migration) database: an in-progress task with a closed_date (B1).
const Database = (await import('better-sqlite3')).default;
{
  const old = new Database(process.env.WORK_TRACKER_DB);
  old.exec(`CREATE TABLE tasks (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT, status TEXT NOT NULL,
            week_start TEXT NOT NULL, created_at INTEGER NOT NULL, closed_date INTEGER);
            CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);`);
  old.prepare(`INSERT INTO tasks VALUES ('legacy', 'Legacy in-progress', NULL, 'in-progress', '2026-11-30', ?, ?)`).run(Date.now() - 5e8, Date.now());
  old.close();
}

const { getDb, SCHEMA_VERSION, getSchemaVersion } = await import('@/lib/db');
const { listBackups } = await import('@/lib/backup');
const tasks = await import('@/actions/tasks');
const entries = await import('@/actions/entries');
const people = await import('@/actions/people');
const projects = await import('@/actions/projects');
const insights = await import('@/actions/insights');
const exportsMod = await import('@/actions/exports');
const inbox = await import('@/actions/inbox');
const { format, startOfWeek } = await import('date-fns');

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.log(`  ✗ ${name}\n    ${e.stack || e}`);
    process.exitCode = 1;
  }
}

const db = getDb();
const week = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');

console.log('M0');
await check('migrations ran to the latest schema', () => assert.equal(getSchemaVersion(db), SCHEMA_VERSION));
await check('B1 backfill: legacy in-progress task has null closed_date', () => {
  assert.equal(db.prepare(`SELECT closed_date FROM tasks WHERE id = 'legacy'`).get().closed_date, null);
});
await check('a pre-migration backup and a backup for today exist', () => {
  const names = listBackups().map((b) => b.name);
  assert.ok(names.some((n) => n.includes('pre-migration')), names.join(','));
  assert.ok(names.some((n) => n.startsWith(format(new Date(), 'yyyy-MM-dd'))));
});
await check('B1: moving to in-progress keeps closed_date null; closing sets it', async () => {
  const { id } = await tasks.addTask({ title: 'B1 check', weekStart: week });
  await tasks.updateTaskStatus(id, 'in-progress');
  assert.equal(db.prepare(`SELECT closed_date FROM tasks WHERE id = ?`).get(id).closed_date, null);
  await tasks.updateTaskStatus(id, 'complete');
  assert.ok(db.prepare(`SELECT closed_date FROM tasks WHERE id = ?`).get(id).closed_date > 0);
  await tasks.updateTaskStatus(id, 'open');
  assert.equal(db.prepare(`SELECT closed_date FROM tasks WHERE id = ?`).get(id).closed_date, null);
});
await check('B4: unknown status and kind are rejected', async () => {
  const { id } = await tasks.addTask({ title: 'B4 check', weekStart: week });
  await assert.rejects(() => tasks.updateTaskStatus(id, 'done-ish'), /Invalid status/);
  await assert.rejects(() => tasks.addTask({ title: 'x', weekStart: week, kind: 'nap' }), /Invalid kind/);
});
await check('B3: stats for a local day include a task closed late that evening', async () => {
  const { id } = await tasks.addTask({ title: 'B3 check', weekStart: week });
  const lateEvening = new Date(2026, 11, 7, 22, 30).getTime(); // Dec 7, 10:30pm local
  db.prepare(`UPDATE tasks SET status = 'win', closed_date = ? WHERE id = ?`).run(lateEvening, id);
  const start = new Date(2026, 11, 7, 0, 0, 0, 0).getTime();
  const end = new Date(2026, 11, 7, 23, 59, 59, 999).getTime();
  const s = await insights.getStats(start, end);
  assert.ok(s.win.tasks.some((t) => t.id === id));
});

console.log('M1');
await check('quick-add: project + impact + two tags + witness in one line', async () => {
  const r = await tasks.quickAddTask('Cut checkout p99 #checkout @Priya-Shah +ops-excellence +dive-deep !p99-latency:820>310ms status:win', week);
  assert.ok(r.ok, JSON.stringify(r));
  const t = await tasks.getTask(r.id);
  assert.equal(t.title, 'Cut checkout p99');
  assert.equal(t.project.name, 'Checkout');
  assert.equal(t.status, 'win');
  assert.deepEqual(t.tags.map((x) => x.key).sort(), ['dive-deep', 'ops-excellence']);
  assert.equal(t.impacts.length, 1);
  assert.equal(t.impacts[0].baseline, 820);
  assert.equal(t.impacts[0].unit, 'ms');
  assert.equal(t.witnesses[0].name, 'Priya Shah');
});
await check('quick-add reuses an existing project by prefix', async () => {
  const r = await tasks.quickAddTask('Second checkout item #check', week);
  const t = await tasks.getTask(r.id);
  assert.equal(t.project.name, 'Checkout');
});
await check('closing as Win with no impact nudges and flags it; Complete does not; Lose asks for lessons', async () => {
  const { id } = await tasks.addTask({ title: 'Prompt check', weekStart: week });
  assert.equal((await tasks.updateTaskStatus(id, 'complete')).prompt, null);
  assert.equal((await tasks.updateTaskStatus(id, 'win')).prompt, 'impact');
  assert.equal(db.prepare(`SELECT needs_impact FROM tasks WHERE id = ?`).get(id).needs_impact, 1);
  assert.equal((await tasks.updateTaskStatus(id, 'lose')).prompt, 'lessons');
});
await check('gap view: empty L6 cells exist and tagged evidence counts this quarter', async () => {
  const g = await insights.getGapView(4);
  const ops = g.l6.find((r) => r.key === 'ops-excellence');
  assert.ok(ops.counts[g.current] >= 1);
  assert.ok(g.l6.some((r) => r.counts[g.current] === 0));
  assert.equal(g.lp[0].diff, true);
});
await check('senior activity closes as Complete and counts toward its dimension', async () => {
  const r = await tasks.quickAddTask('Reviewed ledger design kind:review', week);
  const t = await tasks.getTask(r.id);
  assert.equal(t.status, 'complete');
  const cell = await insights.getGapEntries('technical-design', (await insights.getGapView()).current);
  assert.ok(cell.tasks.some((x) => x.id === r.id));
});

console.log('M2');
await check('supporter meter counts distinct L6+ witnesses of wins and lists their teams', async () => {
  const pr = db.prepare(`SELECT id FROM people WHERE name = 'Priya Shah'`).get();
  await people.updatePerson(pr.id, { name: 'Priya Shah', level: 'L7', team: 'Payments' });
  const { id: p2 } = await people.createPerson({ name: 'Sam Lee', level: 'L6', team: 'Search' });
  const { id: p3 } = await people.createPerson({ name: 'Junior Dev', level: 'L4', team: 'Payments' });
  const win = db.prepare(`SELECT id FROM tasks WHERE title = 'Cut checkout p99'`).get().id;
  await entries.addWitness({ taskId: win, personId: p2, role: 'reviewer' });
  await entries.addWitness({ taskId: win, personId: p3, role: 'beneficiary' });
  const m = await insights.getSupporterMeter();
  assert.equal(m.count, 2);
  assert.deepEqual(m.teams.sort(), ['Payments', 'Search']);
});

console.log('M3');
await check('promo export groups by project then L6 dimension', async () => {
  const from = format(new Date(Date.now() - 180 * 86400000), 'yyyy-MM-dd');
  const to = format(new Date(), 'yyyy-MM-dd');
  const md = await exportsMod.exportPromoByProject(from, to);
  assert.match(md, /^# Promo evidence/m);
  assert.match(md, /^## Checkout$/m);
  assert.match(md, /^### Operational excellence$/m);
  assert.match(md, /p99 latency 820 → 310 ms \(−62%\)/);
  assert.match(md, /Witnesses:\*\* Priya Shah \(L7, Payments\)/);
  const lp = await exportsMod.exportPromoByLP(from, to);
  assert.match(lp, /## Think Big \(differentiator\)/);
  const sup = await exportsMod.exportSupporters(from, to);
  assert.match(sup, /## Priya Shah \(L7, Payments\)/);
});
await check('weekly 1:1 export includes wins and asks', async () => {
  await tasks.saveWeekNotes(week, { blockers: 'Waiting on infra quota', asks: 'Intro to the ledger PM' });
  const md = await exportsMod.exportWeekly(week);
  assert.match(md, /## Wins\n(- .*\n)*- \*\*Cut checkout p99\*\* \(Checkout\) — p99 latency/);
  assert.match(md, /^# 1:1 notes — Week \d+ · \w{3} \d+–/m);
  assert.match(md, /## Asks\n- Intro to the ledger PM/);
});
await check('portfolio has a total row covering all projects', async () => {
  const p = await projects.getPortfolio();
  assert.ok(p.rows.length >= 1);
  assert.ok(p.total.dims.includes('ops-excellence'));
});

console.log('M4');
await check('running a collector twice creates no duplicate inbox items', async () => {
  const a = await inbox.runCollector('sample');
  const b = await inbox.runCollector('sample');
  assert.equal(a.added, 2);
  assert.equal(b.added, 0);
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM inbox_items`).get().n, 2);
});
await check('accepting an inbox item creates a task with the link as an artifact', async () => {
  const [item] = await inbox.listInbox('new');
  const { taskId } = await inbox.acceptInboxItem(item.id);
  const t = await tasks.getTask(taskId);
  assert.equal(t.artifacts.length, 1);
  assert.equal(t.status, 'complete');
});

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${passed} passed${process.exitCode ? ', some failed' : ''}`);
