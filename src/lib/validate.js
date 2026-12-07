// Server-side input checks (B4). Every enum is checked against a fixed list.

export function oneOf(value, allowed, field) {
  if (!allowed.includes(value)) {
    throw new Error(`Invalid ${field}: ${JSON.stringify(value)}. Expected one of ${allowed.join(', ')}.`);
  }
  return value;
}

export function optionalOneOf(value, allowed, field) {
  if (value === null || value === undefined || value === '') return null;
  return oneOf(value, allowed, field);
}

export function str(value, field, { required = false, max = 10000 } = {}) {
  if (value === null || value === undefined) value = '';
  if (typeof value !== 'string') throw new Error(`Invalid ${field}: expected text.`);
  const v = value.trim();
  if (required && !v) throw new Error(`${field} is required.`);
  if (v.length > max) throw new Error(`${field} is too long.`);
  return v || null;
}

export function num(value, field) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`Invalid ${field}: expected a number.`);
  return n;
}

export function dateStr(value, field) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`Invalid ${field}: expected yyyy-MM-dd.`);
  }
  return value;
}

export function url(value, field) {
  const v = str(value, field, { max: 2000 });
  if (!v) return null;
  if (!/^(https?:\/\/|file:\/\/|\/)/i.test(v)) throw new Error(`Invalid ${field}: expected a link starting with http(s)://`);
  return v;
}

export function id(value, field) {
  if (typeof value !== 'string' || !value || value.length > 100) throw new Error(`Invalid ${field}.`);
  return value;
}

export function optionalId(value, field) {
  if (value === null || value === undefined || value === '') return null;
  return id(value, field);
}

/** Exactly one of task_id / project_id. */
export function entryRef({ taskId, projectId }) {
  const t = optionalId(taskId, 'task');
  const p = optionalId(projectId, 'project');
  if (!!t === !!p) throw new Error('Link this to exactly one task or project.');
  return { taskId: t, projectId: p };
}
