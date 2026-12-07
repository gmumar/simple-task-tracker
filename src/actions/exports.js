'use server';

// F8 promo-doc export and F11 weekly 1:1 export. Built from templates; no AI calls.

import { format, addWeeks } from 'date-fns';
import { getDb } from '@/lib/db';
import { hydrateTasks, getTaskRows, entryTags, witnessesFor } from '@/lib/queries';
import { effectiveTagKeys, hasLessons } from '@/lib/evidence';
import { formatImpact, STATUS_META, KIND_LABELS, ARTIFACT_TYPE_LABELS, L6_DIMENSIONS, LEADERSHIP_PRINCIPLES, toDate, weekLabel } from '@/lib/constants';
import { dateStr } from '@/lib/validate';

function bullets(text) {
  const lines = String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length ? lines.map((l) => (/^[-*] /.test(l) ? l : `- ${l}`)).join('\n') : '- None';
}

const fmtDate = (d) => (d ? format(toDate(d), 'MMM d, yyyy') : '');

function rangeMs(from, to) {
  const f = dateStr(from, 'from');
  const t = dateStr(to, 'to');
  if (!f || !t) throw new Error('Pick a start and end date.');
  return { fromMs: toDate(f).getTime(), toMs: toDate(t).getTime() + 86400000 - 1, f, t };
}

function closedTasksInRange(fromMs, toMs) {
  return hydrateTasks(
    getTaskRows(`status IN ('complete', 'win', 'lose') AND closed_date BETWEEN ? AND ?`, [fromMs, toMs])
  );
}

function person(w) {
  const bits = [w.level, w.team].filter(Boolean).join(', ');
  return bits ? `${w.name} (${bits})` : w.name;
}

function link(text, url) {
  return url ? `[${text}](${url})` : text;
}

function impactLine(i) {
  const src = i.source_url ? ` — ${link('source', i.source_url)}` : '';
  return `${formatImpact(i)}${src}`;
}

function taskBlock(t, { heading = '####', extraDims = [] } = {}) {
  const lines = [];
  const meta = [STATUS_META[t.status]?.label, t.kind !== 'delivery' ? KIND_LABELS[t.kind] : null, fmtDate(t.closed_date)].filter(Boolean);
  lines.push(`${heading} ${t.title} (${meta.join(', ')})`);
  const situation = t.situation || t.description;
  if (situation) lines.push(`- **Situation:** ${situation}`);
  if (t.action) lines.push(`- **Action:** ${t.action}`);
  if (t.result) lines.push(`- **Result:** ${t.result}`);
  for (const i of t.impacts) lines.push(`- **Impact:** ${impactLine(i)}`);
  if (t.status === 'lose' && hasLessons(t.lessons)) {
    const l = t.lessons;
    const parts = [l.what && `What happened: ${l.what}`, l.cause && `Root cause: ${l.cause}`, l.change && `What changed: ${l.change}`].filter(Boolean);
    lines.push(`- **Lessons:** ${parts.join('. ')}`);
  }
  if (t.artifacts.length) {
    lines.push(
      `- **Artifacts:** ${t.artifacts.map((a) => `${link(`${ARTIFACT_TYPE_LABELS[a.type] || a.type}: ${a.title}`, a.url)} (${a.my_role})`).join('; ')}`
    );
  }
  if (t.witnesses.length) {
    lines.push(`- **Witnesses:** ${t.witnesses.map((w) => `${person(w)}${w.role !== 'stakeholder' ? ` – ${w.role}` : ''}`).join('; ')}`);
  }
  for (const k of t.kudos) lines.push(`- **Kudos:** “${k.quote}” — ${k.person_name}, ${fmtDate(k.date)}`);
  const lps = t.tags.filter((x) => x.type === 'lp').map((x) => x.label);
  if (lps.length) lines.push(`- **Leadership Principles:** ${lps.join(', ')}`);
  if (extraDims.length) lines.push(`- **Also shows:** ${extraDims.join(', ')}`);
  return lines.join('\n');
}

const dimLabel = Object.fromEntries(L6_DIMENSIONS.map((d) => [d.key, d.label]));

function byDimension(tasks, heading) {
  const groups = new Map(L6_DIMENSIONS.map((d) => [d.key, []]));
  const other = [];
  for (const t of tasks) {
    const dims = L6_DIMENSIONS.map((d) => d.key).filter((k) => effectiveTagKeys(t).has(k));
    if (!dims.length) other.push(t);
    else groups.get(dims[0]).push({ t, extra: dims.slice(1).map((k) => dimLabel[k]) });
  }
  const out = [];
  for (const [key, items] of groups) {
    if (!items.length) continue;
    out.push(`${heading} ${dimLabel[key]}`);
    for (const { t, extra } of items) out.push(taskBlock(t, { heading: `${heading}#`, extraDims: extra }));
  }
  if (other.length) {
    out.push(`${heading} Other evidence`);
    for (const t of other) out.push(taskBlock(t, { heading: `${heading}#` }));
  }
  return out;
}

/** F8: grouped by project, then by L6 dimension. */
export async function exportPromoByProject(from, to) {
  const { fromMs, toMs, f, t } = rangeMs(from, to);
  const db = getDb();
  const tasks = closedTasksInRange(fromMs, toMs);
  const projectIds = [...new Set(tasks.map((x) => x.project_id).filter(Boolean))];
  const projects = projectIds.length
    ? db.prepare(`SELECT * FROM projects WHERE id IN (${projectIds.map(() => '?').join(',')}) ORDER BY start_date, name`).all(...projectIds)
    : [];

  const out = [`# Promo evidence: ${fmtDate(f)} – ${fmtDate(t)}`, ''];
  out.push(
    `${tasks.length} closed entries across ${projects.length} projects. ${tasks.filter((x) => x.status === 'win').length} wins, ${tasks.reduce((a, x) => a + x.impacts.length, 0)} measured impacts.`,
    ''
  );
  for (const p of projects) {
    const pt = tasks.filter((x) => x.project_id === p.id);
    out.push(`## ${p.name}`);
    const meta = [`Scope: ${p.scope}`, p.status, [fmtDate(p.start_date), p.end_date ? fmtDate(p.end_date) : 'present'].filter(Boolean).join(' – ')];
    if (p.scope_approved_at) meta.push(`scope approved by ${p.scope_approved_by} on ${fmtDate(p.scope_approved_at)}`);
    out.push(`*${meta.filter(Boolean).join(' · ')}*`, '');
    if (p.summary) out.push(p.summary, '');
    const pImpacts = db.prepare(`SELECT * FROM impacts WHERE project_id = ?`).all(p.id);
    const pArtifacts = db.prepare(`SELECT * FROM artifacts WHERE project_id = ?`).all(p.id);
    const pWitnesses = witnessesFor({ projectId: p.id });
    const pTags = entryTags('project', p.id);
    if (pImpacts.length || pArtifacts.length || pWitnesses.length || pTags.length) {
      for (const i of pImpacts) out.push(`- **Impact:** ${impactLine(i)}`);
      if (pArtifacts.length) out.push(`- **Artifacts:** ${pArtifacts.map((a) => `${link(a.title, a.url)} (${a.my_role})`).join('; ')}`);
      if (pWitnesses.length) out.push(`- **Stakeholders:** ${pWitnesses.map(person).join('; ')}`);
      if (pTags.length) out.push(`- **Shows:** ${pTags.map((x) => x.label).join(', ')}`);
      out.push('');
    }
    out.push(...byDimension(pt, '###').flatMap((b) => [b, '']));
  }
  const unassigned = tasks.filter((x) => !x.project_id);
  if (unassigned.length) {
    out.push('## Other work', '');
    out.push(...byDimension(unassigned, '###').flatMap((b) => [b, '']));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** F8: flat list by Leadership Principle, differentiators first. */
export async function exportPromoByLP(from, to) {
  const { fromMs, toMs, f, t } = rangeMs(from, to);
  const tasks = closedTasksInRange(fromMs, toMs);
  const out = [`# Evidence by Leadership Principle: ${fmtDate(f)} – ${fmtDate(t)}`, ''];
  for (const lp of LEADERSHIP_PRINCIPLES) {
    const items = tasks.filter((x) => effectiveTagKeys(x).has(lp.key));
    out.push(`## ${lp.label}${lp.diff ? ' (differentiator)' : ''}`);
    if (!items.length) {
      out.push('- *No evidence yet*', '');
      continue;
    }
    for (const x of items) {
      const bits = [x.project?.name, fmtDate(x.closed_date)].filter(Boolean).join(', ');
      const imp = x.impacts.length ? ` — ${x.impacts.map(formatImpact).join('; ')}` : '';
      out.push(`- **${x.title}** (${bits})${imp}`);
    }
    out.push('');
  }
  return out.join('\n').trim() + '\n';
}

/** F8: who saw what. */
export async function exportSupporters(from, to) {
  const { fromMs, toMs, f, t } = rangeMs(from, to);
  const db = getDb();
  const tasks = closedTasksInRange(fromMs, toMs);
  const people = new Map();
  const add = (w, line) => {
    const p = people.get(w.person_id) || { w, lines: [] };
    p.lines.push(line);
    people.set(w.person_id, p);
  };
  for (const x of tasks) for (const w of x.witnesses) add(w, `${x.title} (${STATUS_META[x.status].label}, ${fmtDate(x.closed_date)}) – ${w.role}`);
  for (const p of db.prepare(`SELECT id, name FROM projects WHERE status != 'archived'`).all()) {
    for (const w of witnessesFor({ projectId: p.id })) add(w, `Project: ${p.name} – ${w.role}`);
  }
  const kudos = db
    .prepare(`SELECT k.*, p.name, p.level, p.team FROM kudos k JOIN people p ON p.id = k.person_id WHERE k.date BETWEEN ? AND ?`)
    .all(f, t);
  for (const k of kudos) {
    if (!people.has(k.person_id)) people.set(k.person_id, { w: { name: k.name, level: k.level, team: k.team }, lines: [] });
    people.get(k.person_id).lines.push(`Kudos ${fmtDate(k.date)}: “${k.quote}”${k.source_url ? ` (${link('source', k.source_url)})` : ''}`);
  }
  const sorted = [...people.values()].sort((a, b) => (parseInt(b.w.level?.replace(/\D/g, '') || 0) - parseInt(a.w.level?.replace(/\D/g, '') || 0)) || a.w.name.localeCompare(b.w.name));
  const out = [`# Supporters: ${fmtDate(f)} – ${fmtDate(t)}`, ''];
  for (const p of sorted) {
    out.push(`## ${person(p.w)}`);
    out.push(...p.lines.map((l) => `- ${l}`), '');
  }
  if (!sorted.length) out.push('*No witnesses recorded in this range.*');
  return out.join('\n').trim() + '\n';
}

/** F11: weekly 1:1 notes. */
export async function exportWeekly(weekStart) {
  const ws = dateStr(weekStart, 'week');
  const start = toDate(ws);
  const end = addWeeks(start, 1);
  const tasks = hydrateTasks(
    getTaskRows(
      `(status IN ('open','in-progress') AND created_at < ?) OR (status NOT IN ('open','in-progress') AND closed_date >= ? AND closed_date < ?)`,
      [end.getTime(), start.getTime(), end.getTime()]
    )
  );
  const notes = getDb().prepare(`SELECT * FROM week_notes WHERE week_start = ?`).get(ws) || {};
  const out = [`# 1:1 notes — ${weekLabel(start)}, ${format(start, 'yyyy')}`, ''];

  const wins = tasks.filter((t) => t.status === 'win');
  out.push('## Wins');
  if (!wins.length) out.push('- None this week');
  for (const t of wins) {
    const imp = t.impacts.length ? ` — ${t.impacts.map(formatImpact).join('; ')}` : '';
    out.push(`- **${t.title}**${t.project ? ` (${t.project.name})` : ''}${imp}`);
  }
  out.push('');

  out.push('## Progress by project');
  const groups = new Map();
  for (const t of tasks.filter((x) => x.status !== 'win' && x.status !== 'cancelled')) {
    const k = t.project?.name || 'Other';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  if (!groups.size) out.push('- Nothing else logged');
  for (const [name, items] of [...groups].sort((a, b) => (a[0] === 'Other') - (b[0] === 'Other'))) {
    out.push(`### ${name}`);
    for (const t of items) {
      const imp = t.impacts.length ? ` — ${t.impacts.map(formatImpact).join('; ')}` : '';
      const kind = t.kind !== 'delivery' ? `${KIND_LABELS[t.kind]}: ` : '';
      out.push(`- ${STATUS_META[t.status].label}: ${kind}${t.title}${imp}`);
    }
  }
  out.push('');
  out.push('## Blockers', bullets(notes.blockers), '');
  out.push('## Asks', bullets(notes.asks), '');
  return out.join('\n').trim() + '\n';
}
