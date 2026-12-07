'use server';

import { getDb, uid } from '@/lib/db';
import { loadCollectors } from '@/lib/collectors';
import { ARTIFACT_TYPES, INBOX_STATES } from '@/lib/constants';
import { oneOf, id, str } from '@/lib/validate';
import { format } from 'date-fns';

const DAY = 86400000;

function meta(key) {
  const r = getDb().prepare(`SELECT value FROM meta WHERE key = ?`).get(key);
  return r ? r.value : null;
}
function setMeta(key, value) {
  getDb().prepare(`INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(key, value);
}

export async function listCollectors() {
  const list = await loadCollectors();
  return list.map(({ collect, ...c }) => ({
    ...c,
    config: JSON.parse(meta(`collector_config:${c.id}`) || '{}'),
    lastRun: Number(meta(`collector_last:${c.id}`)) || null,
  }));
}

export async function saveCollectorConfig(collectorId, config) {
  const cid = str(collectorId, 'collector', { required: true, max: 100 });
  if (!config || typeof config !== 'object') throw new Error('Invalid config.');
  const clean = Object.fromEntries(Object.entries(config).map(([k, v]) => [String(k).slice(0, 100), String(v ?? '').slice(0, 5000)]));
  setMeta(`collector_config:${cid}`, JSON.stringify(clean));
  return true;
}

function toMs(v) {
  if (v === null || v === undefined || v === '') return null;
  const ms = v instanceof Date ? v.getTime() : typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(ms) ? ms : null;
}

/** Runs one collector. Duplicates are ignored by external_id (M4). */
export async function runCollector(collectorId) {
  const cid = str(collectorId, 'collector', { required: true, max: 100 });
  const c = (await loadCollectors()).find((x) => x.id === cid);
  if (!c || !c.collect) throw new Error(`Collector "${cid}" not found.`);
  const lastRun = Number(meta(`collector_last:${cid}`)) || Date.now() - 30 * DAY;
  // Overlap by a day so late-arriving items are not missed; duplicates are ignored anyway.
  const since = new Date(lastRun - DAY);
  const config = JSON.parse(meta(`collector_config:${cid}`) || '{}');
  const started = Date.now();
  const items = (await c.collect({ since, config })) || [];

  const db = getDb();
  const ins = db.prepare(
    `INSERT OR IGNORE INTO inbox_items (id, source, external_id, title, url, occurred_at, raw_json, state, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?)`
  );
  let added = 0;
  db.transaction(() => {
    for (const it of items) {
      if (!it || !it.external_id || !it.title) continue;
      const r = ins.run(
        uid(),
        String(it.source || cid).slice(0, 100),
        String(it.external_id).slice(0, 500),
        String(it.title).slice(0, 500),
        it.url ? String(it.url).slice(0, 2000) : null,
        toMs(it.occurred_at),
        it.raw ? JSON.stringify(it.raw).slice(0, 20000) : null,
        Date.now()
      );
      added += r.changes;
    }
  })();
  setMeta(`collector_last:${cid}`, String(started));
  return { found: items.length, added, skipped: items.length - added };
}

export async function listInbox(state = 'new') {
  oneOf(state, INBOX_STATES, 'state');
  return getDb()
    .prepare(
      `SELECT i.*, t.title AS task_title FROM inbox_items i LEFT JOIN tasks t ON t.id = i.task_id
       WHERE i.state = ? ORDER BY i.occurred_at DESC, i.created_at DESC LIMIT 500`
    )
    .all(state);
}

export async function inboxCount() {
  return getDb().prepare(`SELECT COUNT(*) AS n FROM inbox_items WHERE state = 'new'`).get().n;
}

function getItem(itemId) {
  const it = getDb().prepare(`SELECT * FROM inbox_items WHERE id = ?`).get(id(itemId, 'item'));
  if (!it) throw new Error('Inbox item not found.');
  return it;
}

function guessArtifactType(it) {
  if (it.source === 'git-log') return 'code-review';
  return 'other';
}

/** Accept as a new task: logged as Complete at the time it happened, with the link as an artifact. */
export async function acceptInboxItem(itemId) {
  const db = getDb();
  const it = getItem(itemId);
  const at = it.occurred_at || Date.now();
  const taskId = uid();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO tasks (id, title, description, status, week_start, created_at, closed_date, kind) VALUES (?, ?, ?, 'complete', ?, ?, ?, 'delivery')`
    ).run(taskId, it.title, null, format(new Date(at), 'yyyy-MM-dd'), at, at);
    if (it.url) {
      db.prepare(`INSERT INTO artifacts (id, task_id, type, title, url, my_role, date, created_at) VALUES (?, ?, ?, ?, ?, 'author', ?, ?)`).run(
        uid(),
        taskId,
        guessArtifactType(it),
        it.title,
        it.url,
        format(new Date(at), 'yyyy-MM-dd'),
        Date.now()
      );
    }
    db.prepare(`UPDATE inbox_items SET state = 'accepted', task_id = ? WHERE id = ?`).run(taskId, it.id);
  })();
  return { taskId };
}

/** Attach to an existing task as an artifact. */
export async function attachInboxItem(itemId, taskId, type) {
  const db = getDb();
  const it = getItem(itemId);
  const tid = id(taskId, 'task');
  const t = type ? oneOf(type, ARTIFACT_TYPES, 'artifact type') : guessArtifactType(it);
  db.transaction(() => {
    db.prepare(`INSERT INTO artifacts (id, task_id, type, title, url, my_role, date, created_at) VALUES (?, ?, ?, ?, ?, 'author', ?, ?)`).run(
      uid(),
      tid,
      t,
      it.title,
      it.url,
      it.occurred_at ? format(new Date(it.occurred_at), 'yyyy-MM-dd') : null,
      Date.now()
    );
    db.prepare(`UPDATE inbox_items SET state = 'accepted', task_id = ? WHERE id = ?`).run(tid, it.id);
  })();
  return true;
}

export async function dismissInboxItem(itemId) {
  getDb().prepare(`UPDATE inbox_items SET state = 'dismissed' WHERE id = ?`).run(getItem(itemId).id);
  return true;
}

export async function restoreInboxItem(itemId) {
  getDb().prepare(`UPDATE inbox_items SET state = 'new', task_id = NULL WHERE id = ?`).run(getItem(itemId).id);
  return true;
}
