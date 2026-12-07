import Database from 'better-sqlite3';
import fs from 'fs';
import { format } from 'date-fns';
import { backupDatabase, dbPath, hasBackupForDay } from './backup';
import { L6_DIMENSIONS, LEADERSHIP_PRINCIPLES } from './constants';

// The connection lives on globalThis so route handlers and server actions
// (which may be bundled separately) share it, and so import can close/reopen it.
const G = globalThis;
G.__wt ??= { db: null, lastBackupDay: null };

const BASE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL,
    week_start TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    closed_date INTEGER
  );
  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`;

export const MIGRATIONS = [
  {
    version: 1,
    name: 'b1-closed-date-backfill',
    up: (db) => {
      db.exec(`UPDATE tasks SET closed_date = NULL WHERE status IN ('open', 'in-progress')`);
    },
  },
  {
    version: 2,
    name: 'v2-evidence-model',
    up: (db) => {
      db.exec(`
        CREATE TABLE projects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          summary TEXT,
          scope TEXT NOT NULL DEFAULT 'team',
          status TEXT NOT NULL DEFAULT 'active',
          start_date TEXT,
          end_date TEXT,
          scope_approved_at INTEGER,
          scope_approved_by TEXT,
          scope_notes TEXT,
          created_at INTEGER NOT NULL
        );

        ALTER TABLE tasks ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;
        ALTER TABLE tasks ADD COLUMN kind TEXT NOT NULL DEFAULT 'delivery';
        ALTER TABLE tasks ADD COLUMN situation TEXT;
        ALTER TABLE tasks ADD COLUMN action TEXT;
        ALTER TABLE tasks ADD COLUMN result TEXT;
        ALTER TABLE tasks ADD COLUMN lessons TEXT;
        ALTER TABLE tasks ADD COLUMN needs_impact INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE tasks ADD COLUMN deleted_at INTEGER;
        CREATE INDEX idx_tasks_project ON tasks(project_id);
        CREATE INDEX idx_tasks_closed ON tasks(closed_date);

        CREATE TABLE impacts (
          id TEXT PRIMARY KEY,
          task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
          project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
          metric TEXT NOT NULL,
          unit TEXT,
          baseline REAL,
          result REAL,
          direction TEXT,
          source_url TEXT,
          measured_at TEXT,
          remeasure_due TEXT,
          confidence TEXT NOT NULL DEFAULT 'measured',
          created_at INTEGER NOT NULL
        );
        CREATE INDEX idx_impacts_task ON impacts(task_id);
        CREATE INDEX idx_impacts_project ON impacts(project_id);

        CREATE TABLE tags (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          type TEXT NOT NULL,
          key TEXT NOT NULL UNIQUE,
          label TEXT NOT NULL,
          is_differentiator INTEGER NOT NULL DEFAULT 0,
          sort INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE entry_tags (
          entry_type TEXT NOT NULL,
          entry_id TEXT NOT NULL,
          tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
          PRIMARY KEY (entry_type, entry_id, tag_id)
        );

        CREATE TABLE people (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          role TEXT,
          level TEXT,
          team TEXT,
          relationship TEXT,
          notes TEXT,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE witnesses (
          id TEXT PRIMARY KEY,
          task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
          project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
          person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
          role TEXT NOT NULL DEFAULT 'stakeholder',
          created_at INTEGER NOT NULL
        );
        CREATE INDEX idx_witnesses_person ON witnesses(person_id);

        CREATE TABLE kudos (
          id TEXT PRIMARY KEY,
          person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
          date TEXT NOT NULL,
          quote TEXT NOT NULL,
          source_url TEXT,
          task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE artifacts (
          id TEXT PRIMARY KEY,
          task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
          project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
          type TEXT NOT NULL,
          title TEXT NOT NULL,
          url TEXT,
          my_role TEXT NOT NULL DEFAULT 'author',
          date TEXT,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE inbox_items (
          id TEXT PRIMARY KEY,
          source TEXT NOT NULL,
          external_id TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          url TEXT,
          occurred_at INTEGER,
          raw_json TEXT,
          state TEXT NOT NULL DEFAULT 'new',
          task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE week_notes (
          week_start TEXT PRIMARY KEY,
          blockers TEXT,
          asks TEXT
        );
      `);
    },
  },
];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

function seedTags(db) {
  const insert = db.prepare(
    `INSERT INTO tags (type, key, label, is_differentiator, sort) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET label = excluded.label, is_differentiator = excluded.is_differentiator, sort = excluded.sort`
  );
  L6_DIMENSIONS.forEach((d, i) => insert.run('l6', d.key, d.label, 0, i));
  LEADERSHIP_PRINCIPLES.forEach((lp, i) => insert.run('lp', lp.key, lp.label, lp.diff ? 1 : 0, i));
}

export function getSchemaVersion(db) {
  const row = db.prepare(`SELECT value FROM meta WHERE key = 'schema_version'`).get();
  return row ? Number(row.value) : 0;
}

function migrate(db) {
  const current = getSchemaVersion(db);
  if (current > SCHEMA_VERSION) {
    throw new Error(`Database schema v${current} is newer than this app (v${SCHEMA_VERSION}).`);
  }
  const pending = MIGRATIONS.filter((m) => m.version > current);
  if (pending.length) {
    const hasData = db.prepare(`SELECT COUNT(*) AS n FROM tasks`).get().n > 0;
    if (hasData) backupDatabase(db, `pre-migration-v${current}`);
    db.pragma('foreign_keys = OFF');
    const run = db.transaction(() => {
      for (const m of pending) {
        m.up(db);
        db.prepare(`INSERT INTO meta (key, value) VALUES ('schema_version', ?)
                    ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(String(m.version));
      }
    });
    run();
  }
  db.pragma('foreign_keys = ON');
  seedTags(db);
  // Purge soft-deleted tasks once the undo window is long gone.
  db.prepare(`DELETE FROM tasks WHERE deleted_at IS NOT NULL AND deleted_at < ?`).run(Date.now() - 86400000);
}

function ensureDailyBackup(db) {
  const today = format(new Date(), 'yyyy-MM-dd');
  if (G.__wt.lastBackupDay === today) return;
  if (!hasBackupForDay(today)) backupDatabase(db, 'daily');
  G.__wt.lastBackupDay = today;
}

export function openDb() {
  const db = new Database(dbPath());
  db.exec(BASE_SCHEMA);
  migrate(db);
  return db;
}

export function getDb() {
  if (!G.__wt.db || !G.__wt.db.open) G.__wt.db = openDb();
  ensureDailyBackup(G.__wt.db);
  return G.__wt.db;
}

export function closeDb() {
  if (G.__wt.db && G.__wt.db.open) G.__wt.db.close();
  G.__wt.db = null;
}

export function dbFileExists() {
  return fs.existsSync(dbPath());
}

export function uid() {
  return crypto.randomUUID();
}
