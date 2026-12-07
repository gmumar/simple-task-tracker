'use server';

import { getDb, getSchemaVersion } from '@/lib/db';
import { backupDatabase, listBackups, backupsDir } from '@/lib/backup';
import path from 'path';

export async function backupNow() {
  const file = backupDatabase(getDb(), 'manual');
  return { name: path.basename(file) };
}

export async function getSystemInfo() {
  const db = getDb();
  return {
    schemaVersion: getSchemaVersion(db),
    backupsDir: backupsDir(),
    backups: listBackups().slice(0, 50),
  };
}
