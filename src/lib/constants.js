// Shared enums and pure helpers. Safe to import from client and server code.

export const STATUSES = ['open', 'in-progress', 'complete', 'win', 'lose', 'cancelled'];
export const OPEN_STATUSES = ['open', 'in-progress'];
export const CLOSED_STATUSES = ['complete', 'win', 'lose', 'cancelled'];

export const STATUS_META = {
  open: { label: 'Open', color: 'var(--status-open)', icon: 'Circle' },
  'in-progress': { label: 'In progress', color: 'var(--status-progress)', icon: 'Play' },
  complete: { label: 'Complete', color: 'var(--status-complete)', icon: 'CheckCircle2' },
  win: { label: 'Win', color: 'var(--status-win)', icon: 'Trophy' },
  lose: { label: 'Lose', color: 'var(--status-lose)', icon: 'XCircle' },
  cancelled: { label: 'Cancelled', color: 'var(--status-cancelled)', icon: 'Ban' },
};

// Keyboard 1–5 on a focused card.
export const STATUS_HOTKEYS = { 1: 'open', 2: 'in-progress', 3: 'complete', 4: 'win', 5: 'lose' };

export const KINDS = ['delivery', 'design-review', 'interview', 'mentoring', 'coe', 'oncall-fix', 'doc', 'other'];
export const KIND_LABELS = {
  delivery: 'Delivery',
  'design-review': 'Design review',
  interview: 'Interview',
  mentoring: 'Mentoring',
  coe: 'COE',
  'oncall-fix': 'On-call fix',
  doc: 'Doc',
  other: 'Other',
};
// Aliases accepted by the quick-add `kind:` token.
export const KIND_ALIASES = {
  review: 'design-review',
  design: 'design-review',
  dr: 'design-review',
  interview: 'interview',
  loop: 'interview',
  mentor: 'mentoring',
  mentoring: 'mentoring',
  coe: 'coe',
  oncall: 'oncall-fix',
  'on-call': 'oncall-fix',
  fix: 'oncall-fix',
  doc: 'doc',
  delivery: 'delivery',
  other: 'other',
};
// Senior activities (F5): skip the Win/Lose flow and close as Complete.
export const SENIOR_KINDS = ['design-review', 'interview', 'mentoring', 'coe', 'oncall-fix', 'doc'];
// Which L6 dimension a senior activity counts toward in the gap view.
export const KIND_DIMENSION = {
  'design-review': 'technical-design',
  interview: 'mentoring-hiring',
  mentoring: 'mentoring-hiring',
  coe: 'ops-excellence',
  'oncall-fix': 'ops-excellence',
  doc: 'writing',
};

export const L6_DIMENSIONS = [
  { key: 'scope-impact', label: 'Scope and impact' },
  { key: 'ambiguity', label: 'Ambiguity' },
  { key: 'technical-design', label: 'Technical design' },
  { key: 'ops-excellence', label: 'Operational excellence' },
  { key: 'influence', label: 'Influence across teams' },
  { key: 'mentoring-hiring', label: 'Mentoring and hiring' },
  { key: 'writing', label: 'Writing' },
];

// Differentiators first.
export const LEADERSHIP_PRINCIPLES = [
  { key: 'think-big', label: 'Think Big', diff: true },
  { key: 'are-right-a-lot', label: 'Are Right, A Lot', diff: true },
  { key: 'hire-develop', label: 'Hire and Develop the Best', diff: true },
  { key: 'invent-simplify', label: 'Invent and Simplify', diff: true },
  { key: 'customer-obsession', label: 'Customer Obsession' },
  { key: 'ownership', label: 'Ownership' },
  { key: 'learn-be-curious', label: 'Learn and Be Curious' },
  { key: 'highest-standards', label: 'Insist on the Highest Standards' },
  { key: 'bias-for-action', label: 'Bias for Action' },
  { key: 'frugality', label: 'Frugality' },
  { key: 'earn-trust', label: 'Earn Trust' },
  { key: 'dive-deep', label: 'Dive Deep' },
  { key: 'backbone', label: 'Have Backbone; Disagree and Commit' },
  { key: 'deliver-results', label: 'Deliver Results' },
  { key: 'best-employer', label: "Strive to be Earth's Best Employer" },
  { key: 'success-scale', label: 'Success and Scale Bring Broad Responsibility' },
];

export const PROJECT_SCOPES = ['team', 'multi-team', 'org', 'company'];
export const PROJECT_STATUSES = ['planned', 'active', 'done', 'archived'];
export const IMPACT_DIRECTIONS = ['up', 'down'];
export const IMPACT_CONFIDENCE = ['measured', 'estimated'];
export const WITNESS_ROLES = ['stakeholder', 'reviewer', 'beneficiary'];
export const ARTIFACT_TYPES = ['design-doc', '6-pager', 'coe', 'wiki-page', 'code-review', 'launch-post', 'other'];
export const ARTIFACT_TYPE_LABELS = {
  'design-doc': 'Design doc',
  '6-pager': '6-pager',
  coe: 'COE',
  'wiki-page': 'Wiki page',
  'code-review': 'Code review',
  'launch-post': 'Launch post',
  other: 'Other',
};
export const WRITING_TYPES = ['design-doc', '6-pager', 'coe', 'wiki-page'];
export const ARTIFACT_ROLES = ['author', 'reviewer'];
export const INBOX_STATES = ['new', 'accepted', 'dismissed'];
export const RELATIONSHIPS = ['manager', 'skip', 'peer', 'partner', 'mentee', 'customer', 'other'];
export const LEVELS = ['L4', 'L5', 'L6', 'L7', 'L8', 'L10', 'other'];
export const SUPPORTER_TARGET = 6;

export function levelNumber(level) {
  const m = /(\d+)/.exec(level || '');
  return m ? Number(m[1]) : 0;
}
export const isL6Plus = (level) => levelNumber(level) >= 6;

export function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

/** "p99 latency 820 → 310 ms (−62%)" */
export function formatImpact(i) {
  if (!i) return '';
  const unit = i.unit ? ` ${i.unit}` : '';
  const hasB = i.baseline !== null && i.baseline !== undefined && i.baseline !== '';
  const hasR = i.result !== null && i.result !== undefined && i.result !== '';
  const est = i.confidence === 'estimated' ? ' (est.)' : '';
  if (hasB && hasR) {
    const b = Number(i.baseline);
    const r = Number(i.result);
    let pct = '';
    if (b !== 0) {
      const raw = ((r - b) / Math.abs(b)) * 100;
      const mag = Math.round(Math.abs(raw)); // round the size, so −87.5% shows as −88%
      pct = ` (${mag === 0 ? '' : raw > 0 ? '+' : '−'}${mag}%)`;
    }
    return `${i.metric} ${fmtNum(b)} → ${fmtNum(r)}${unit}${pct}${est}`;
  }
  if (hasR) return `${i.metric}: ${fmtNum(Number(i.result))}${unit}${est}`;
  return `${i.metric}${est}`;
}
function fmtNum(n) {
  return Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** Calendar quarter key like "2026-Q4" for a Date / ms / yyyy-MM-dd. */
export function quarterKey(d) {
  const date = toDate(d);
  if (!date) return null;
  return `${date.getFullYear()}-Q${Math.floor(date.getMonth() / 3) + 1}`;
}
export function lastQuarters(n, now = new Date()) {
  const out = [];
  let y = now.getFullYear();
  let q = Math.floor(now.getMonth() / 3) + 1;
  for (let i = 0; i < n; i++) {
    out.unshift(`${y}-Q${q}`);
    q -= 1;
    if (q === 0) {
      q = 4;
      y -= 1;
    }
  }
  return out;
}
/** Local-time Date from ms, Date or 'yyyy-MM-dd'. Never parses a date-only string as UTC. */
export function toDate(d) {
  if (d === null || d === undefined || d === '') return null;
  if (d instanceof Date) return d;
  if (typeof d === 'number') return new Date(d);
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Date(`${d}T00:00:00`);
  return new Date(d);
}

export function durationLabel(fromMs, toMs) {
  const a = toDate(fromMs);
  const b = toDate(toMs);
  if (!a || !b) return '';
  const da = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const db = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  const days = Math.round((db - da) / 86400000);
  if (days <= 0) return 'Same day';
  return days === 1 ? '1 day' : `${days} days`;
}

export function ageLabel(ms, now = Date.now()) {
  const days = Math.floor((now - ms) / 86400000);
  if (days <= 0) return 'today';
  if (days < 7) return `${days}d`;
  if (days < 60) return `${Math.floor(days / 7)}w`;
  return `${Math.floor(days / 30)}mo`;
}

/** "Week 19 · May 4–10" (or "Apr 28–May 4" across months). */
export function weekLabel(weekStartDate) {
  const s = toDate(weekStartDate);
  const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
  const mon = (d) => d.toLocaleString('en-US', { month: 'short' });
  const range = s.getMonth() === e.getMonth() ? `${mon(s)} ${s.getDate()}–${e.getDate()}` : `${mon(s)} ${s.getDate()}–${mon(e)} ${e.getDate()}`;
  return `Week ${isoWeek(s)} · ${range}`;
}
export function isoWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}
