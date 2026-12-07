import { NextResponse } from 'next/server';
import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { getDb, closeDb, getSchemaVersion, SCHEMA_VERSION } from '@/lib/db';
import { backupDatabase, dbPath } from '@/lib/backup';

const SQLITE_HEADER = Buffer.from('SQLite format 3\0', 'latin1');
const REQUIRED_TABLES = ['tasks', 'meta'];

function fail(message, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Opens the upload read-only and checks it is a healthy tracker database. */
function validateCandidate(file) {
  let db;
  try {
    db = new Database(file, { readonly: true, fileMustExist: true });
    const check = db.pragma('integrity_check', { simple: true });
    if (check !== 'ok') return `Integrity check failed: ${check}`;
    const tables = new Set(db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all().map((r) => r.name));
    const missing = REQUIRED_TABLES.filter((t) => !tables.has(t));
    if (missing.length) return `Not a tracker database: missing table(s) ${missing.join(', ')}.`;
    const cols = new Set(db.prepare(`PRAGMA table_info(tasks)`).all().map((c) => c.name));
    for (const c of ['id', 'title', 'status', 'created_at', 'closed_date']) {
      if (!cols.has(c)) return `Not a tracker database: tasks.${c} is missing.`;
    }
    const v = getSchemaVersion(db);
    if (v > SCHEMA_VERSION) return `This file uses schema v${v}, newer than this app (v${SCHEMA_VERSION}).`;
    return null;
  } catch (e) {
    return `Could not open the file as SQLite: ${e.message}`;
  } finally {
    db?.close();
  }
}

export async function POST(request) {
  let tmp;
  try {
    const data = await request.formData();
    const file = data.get('file');
    if (!file || typeof file === 'string') return fail('No file uploaded.');

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length < 100 || !buffer.subarray(0, 16).equals(SQLITE_HEADER)) {
      return fail('That file is not a SQLite database. Nothing was changed.');
    }

    tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wt-import-')), 'candidate.sqlite');
    fs.writeFileSync(tmp, buffer);
    const problem = validateCandidate(tmp);
    if (problem) return fail(`${problem} Nothing was changed.`);

    // 1. Back up the live database.
    const target = dbPath();
    const backup = backupDatabase(getDb(), 'pre-import');

    // 2. Stage next to the live file so the rename is atomic (same filesystem).
    const staged = `${target}.import-${Date.now()}`;
    fs.copyFileSync(tmp, staged);

    // 3. Close, swap, reopen (reopening runs migrations on the imported file).
    closeDb();
    try {
      for (const ext of ['-wal', '-shm', '-journal']) fs.rmSync(target + ext, { force: true });
      fs.renameSync(staged, target);
      getDb();
    } catch (e) {
      closeDb();
      fs.copyFileSync(backup, target);
      getDb();
      fs.rmSync(staged, { force: true });
      return fail(`Import failed and the previous database was restored: ${e.message}`, 500);
    }
    return NextResponse.json({ success: true, backup: path.basename(backup) });
  } catch (e) {
    console.error(e);
    return fail('Failed to import the database. Nothing was changed.', 500);
  } finally {
    if (tmp) fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
  }
}
