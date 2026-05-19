'use server';

import db from '@/lib/db';
import { startOfWeek, format, addWeeks } from 'date-fns';

/**
 * Valid statuses: 'open', 'in-progress', 'win', 'lose', 'cancelled', 'complete'
 */

export async function getWeekStartString(date = new Date()) {
  const weekStart = startOfWeek(date, { weekStartsOn: 1 }); // Monday
  return format(weekStart, 'yyyy-MM-dd');
}

export async function getTasksForWeek(weekStart) {
  const dateStr = weekStart || await getWeekStartString();

  const weekStartDate = new Date(`${dateStr}T00:00:00`);
  const weekStartMs = weekStartDate.getTime();
  const weekEndMs = addWeeks(weekStartDate, 1).getTime();

  const stmt = db.prepare(`
    SELECT * FROM tasks
    WHERE
      (status IN ('open', 'in-progress') AND created_at < ?)
      OR
      (status NOT IN ('open', 'in-progress') AND closed_date >= ? AND closed_date < ?)
    ORDER BY created_at ASC
  `);
  let tasks = stmt.all(weekEndMs, weekStartMs, weekEndMs);

  return tasks;
}

export async function addTask(title, description, weekStart) {
  const ws = weekStart || await getWeekStartString();
  const stmt = db.prepare(`
    INSERT INTO tasks (id, title, description, status, week_start, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  stmt.run(crypto.randomUUID(), title, description || null, 'open', ws, Date.now());
  return true;
}

export async function updateTaskStatus(id, status) {
  const closedDate = status !== 'open' ? Date.now() : null;
  const stmt = db.prepare(`UPDATE tasks SET status = ?, closed_date = ? WHERE id = ?`);
  stmt.run(status, closedDate, id);
  return true;
}

export async function updateTask(id, title, description, createdAt) {
  const stmt = db.prepare(`UPDATE tasks SET title = ?, description = ?, created_at = ? WHERE id = ?`);
  stmt.run(title, description, createdAt, id);
  return true;
}

export async function deleteTask(id) {
  const stmt = db.prepare(`DELETE FROM tasks WHERE id = ?`);
  stmt.run(id);
  return true;
}

export async function getStats(startDate, endDate) {
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();

  const stmt = db.prepare(`
    SELECT id, title, description, status, closed_date 
    FROM tasks 
    WHERE closed_date BETWEEN ? AND ?
    ORDER BY closed_date DESC
  `);
  const tasks = stmt.all(start, end);

  const createdStmt = db.prepare(`SELECT COUNT(*) AS count FROM tasks WHERE created_at BETWEEN ? AND ?`);
  const totalCreated = createdStmt.get(start, end).count;

  const stats = { 
    win: { count: 0, tasks: [] }, 
    lose: { count: 0, tasks: [] }, 
    cancelled: { count: 0, tasks: [] }, 
    complete: { count: 0, tasks: [] },
    totalCreated
  };

  for (const task of tasks) {
    if (stats[task.status] && Array.isArray(stats[task.status].tasks)) {
      stats[task.status].count++;
      stats[task.status].tasks.push(task);
    }
  }
  return stats;
}
