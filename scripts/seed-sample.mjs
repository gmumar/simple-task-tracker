// Fills a database with fictional sample data, for demos and screenshots.
//   WORK_TRACKER_DB=/tmp/demo.sqlite npm run seed:sample
// Refuses to touch a database that already has entries unless --force is passed.
import './alias.mjs';
import { format, subDays, startOfWeek } from 'date-fns';

if (!process.env.WORK_TRACKER_DB) {
  console.error('Set WORK_TRACKER_DB to the sample database path, e.g. WORK_TRACKER_DB=/tmp/demo.sqlite');
  process.exit(1);
}

const { getDb } = await import('@/lib/db');
const tasks = await import('@/actions/tasks');
const entries = await import('@/actions/entries');
const people = await import('@/actions/people');
const projects = await import('@/actions/projects');

const db = getDb();
const existing = db.prepare(`SELECT COUNT(*) AS n FROM tasks WHERE title NOT LIKE 'Sample:%'`).get().n;
if (existing > 0 && !process.argv.includes('--force')) {
  console.error(`This database already has ${existing} entries. Pass --force to add sample data anyway.`);
  process.exit(1);
}

const week = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
const ago = (d) => subDays(new Date(), d).getTime();
const setDates = (id, created, closed) => db.prepare(`UPDATE tasks SET created_at = ?, closed_date = ? WHERE id = ?`).run(created, closed, id);

const alex = (await people.createPerson({ name: 'Alex Rivera', level: 'L7', team: 'Payments', role: 'Principal Engineer', relationship: 'partner' })).id;
const morgan = (await people.createPerson({ name: 'Morgan Lee', level: 'L6', team: 'Search', role: 'Sr. Manager', relationship: 'skip' })).id;
const sam = (await people.createPerson({ name: 'Sam Patel', level: 'L6', team: 'Checkout', role: 'Manager', relationship: 'manager' })).id;
const jo = (await people.createPerson({ name: 'Jo Kim', level: 'L4', team: 'Checkout', role: 'SDE', relationship: 'mentee' })).id;

const checkout = (await projects.createProject({ name: 'Checkout latency', summary: 'Cut checkout p99 latency in half across three services.', scope: 'multi-team', startDate: format(subDays(new Date(), 120), 'yyyy-MM-dd') })).id;
const ledger = (await projects.createProject({ name: 'Ledger migration', summary: 'Move order ledger off the legacy store with zero downtime.', scope: 'org', startDate: format(subDays(new Date(), 60), 'yyyy-MM-dd') })).id;
await projects.approveScope(checkout, { approvedBy: 'Sam Patel', notes: 'Agreed this is L6 scope: three teams, org-level metric.', date: format(subDays(new Date(), 100), 'yyyy-MM-dd') });

let r = await tasks.quickAddTask('Sample: Cut checkout p99 latency #checkout-latency +scope-impact +dive-deep !p99-latency:820>310ms status:win', week);
setDates(r.id, ago(30), ago(12));
await entries.addWitness({ taskId: r.id, personId: alex, role: 'reviewer' });
await entries.addWitness({ taskId: r.id, personId: sam, role: 'stakeholder' });
await entries.addArtifact({ taskId: r.id, type: 'design-doc', title: 'Checkout caching design', url: 'https://example.com/docs/checkout-caching', myRole: 'author' });
await tasks.updateTask(r.id, { situation: 'Checkout p99 was 820 ms and rising with traffic.', action: 'Designed a read-through cache and moved two calls off the hot path.', result: 'p99 fell to 310 ms; conversion recovered.' });
await people.addKudos({ personId: alex, quote: 'The caching design was the clearest doc I read this quarter.', taskId: r.id, date: format(subDays(new Date(), 10), 'yyyy-MM-dd') });

r = await tasks.quickAddTask('Sample: Reviewed search indexing design kind:review @morgan-lee +technical-design', week);
setDates(r.id, ago(20), ago(20));

r = await tasks.quickAddTask('Sample: Ran interview loop for SDE II kind:interview +hire-develop', week);
setDates(r.id, ago(8), ago(8));

r = await tasks.quickAddTask('Sample: Mentored Jo on on-call runbooks kind:mentoring @jo-kim +hire-develop', week);
setDates(r.id, ago(3), ago(3));

r = await tasks.quickAddTask('Sample: Dual-write ledger events #ledger-migration +ambiguity +think-big status:in-progress', week);
setDates(r.id, ago(9), null);
await entries.addWitness({ projectId: ledger, personId: morgan, role: 'stakeholder' });

r = await tasks.quickAddTask('Sample: Backfill job missed its launch date #ledger-migration status:lose', week);
setDates(r.id, ago(5), ago(2));
await tasks.updateTask(r.id, { lessons: { what: 'Backfill slipped two weeks.', cause: 'Throughput estimate ignored throttling.', change: 'Load-test every backfill before committing a date.' } });

r = await tasks.quickAddTask('Sample: Write COE for cart outage kind:coe +ops-excellence +highest-standards', week);
setDates(r.id, ago(1), ago(1));
await entries.addArtifact({ taskId: r.id, type: 'coe', title: 'COE: cart outage', url: 'https://example.com/coe/cart', myRole: 'author' });

r = await tasks.quickAddTask('Sample: Fix flaky payment retries #checkout-latency', week);
setDates(r.id, ago(2), null);

console.log('Sample data added.');
