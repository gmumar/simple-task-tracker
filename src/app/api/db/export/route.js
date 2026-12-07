import { NextResponse } from 'next/server';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { format } from 'date-fns';
import { getDb } from '@/lib/db';

export async function GET() {
  // VACUUM INTO gives a consistent snapshot even while the app is writing.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-export-'));
  const file = path.join(dir, 'export.sqlite');
  try {
    getDb().exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    const buf = fs.readFileSync(file);
    return new NextResponse(buf, {
      headers: {
        'Content-Disposition': `attachment; filename="work-tracker-${format(new Date(), 'yyyy-MM-dd')}.sqlite"`,
        'Content-Type': 'application/x-sqlite3',
      },
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
