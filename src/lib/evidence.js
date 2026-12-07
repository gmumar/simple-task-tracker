// Pure rules for what counts as evidence. Shared by server queries and exports.
import { KIND_DIMENSION, OPEN_STATUSES } from './constants';

/** Tag keys a task counts toward: its own tags, its kind (F5) and lessons on a Lose (F7). */
export function effectiveTagKeys(task) {
  const keys = new Set((task.tags || []).map((t) => t.key));
  if (KIND_DIMENSION[task.kind]) keys.add(KIND_DIMENSION[task.kind]);
  if (task.status === 'lose' && hasLessons(task.lessons)) {
    keys.add('learn-be-curious');
    keys.add('ops-excellence');
  }
  return keys;
}

export function hasLessons(l) {
  if (!l) return false;
  if (typeof l === 'string') return l.trim().length > 0;
  return !!(l.what || l.cause || l.change);
}

/** Cancelled work is not evidence. */
export function isEvidence(task) {
  return task.status !== 'cancelled';
}

/** The moment a task "happened": its close date, or its start while still open. */
export function evidenceTime(task) {
  return OPEN_STATUSES.includes(task.status) || !task.closed_date ? task.created_at : task.closed_date;
}
