import fs from 'fs';
import path from 'path';
import { format } from 'date-fns';

export function dbPath() {
  return process.env.WORK_TRACKER_DB || path.join(process.cwd(), 'work-tracker.sqlite');
}

export function backupsDir() {
  return path.join(path.dirname(dbPath()), 'backups');
}

const KEEP_DAYS = 30;

/** Consistent copy of the live database into backups/<timestamp>-<reason>.sqlite. */
export function backupDatabase(db, reason = 'manual') {
  const dir = backupsDir();
  fs.mkdirSync(dir, { recursive: true });
  const name = `${format(new Date(), "yyyy-MM-dd'T'HH-mm-ss-SSS")}-${reason}.sqlite`;
  const file = path.join(dir, name);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  pruneBackups();
  return file;
}

export function listBackups() {
  const dir = backupsDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}T.*\.sqlite$/.test(f))
    .sort()
    .reverse()
    .map((f) => ({ name: f, size: fs.statSync(path.join(dir, f)).size }));
}

export function hasBackupForDay(day) {
  return listBackups().some((b) => b.name.startsWith(day));
}

/** Keep every copy from the last 30 days that have backups, plus the newest copy of each older month. */
export function pruneBackups() {
  const dir = backupsDir();
  const files = listBackups().map((b) => b.name); // newest first
  const days = [...new Set(files.map((f) => f.slice(0, 10)))];
  const keepDays = new Set(days.slice(0, KEEP_DAYS));
  const keptMonths = new Set();
  for (const f of files) {
    const day = f.slice(0, 10);
    if (keepDays.has(day)) continue;
    const month = f.slice(0, 7);
    if (!keptMonths.has(month)) {
      keptMonths.add(month);
      continue;
    }
    fs.rmSync(path.join(dir, f), { force: true });
  }
}
