// Quick-add syntax parser. Pure, shared by the client (preview) and server (save).
//
//   Fixed p99 regression #checkout @Priya +ops-excellence +dive-deep kind:coe !p99-latency:820>310ms // details
//
//   #project      project (matched by name; created if new)
//   @person       witness (matched by name; created if new)
//   +tag          L6 dimension or Leadership Principle key, e.g. +think-big
//   kind:review   design-review, interview, mentoring, coe, oncall, doc, delivery, other
//   status:win    open, in-progress, complete, win, lose, cancelled
//   !metric:820>310ms   impact (baseline > result unit); dashes in the metric become spaces
//   // text      everything after " // " becomes the details

import { KIND_ALIASES, KINDS, STATUSES, slugify } from './constants';

const IMPACT_RE = /^!([^:]+):(-?[\d.,]+)(?:(?:>|->|→)(-?[\d.,]+))?([^\d\s][^\s]*)?$/;

export function parseQuickAdd(input) {
  const out = {
    title: '',
    description: null,
    project: null,
    people: [],
    tags: [],
    kind: null,
    status: null,
    impact: null,
    errors: [],
  };
  let text = String(input || '');
  const sep = text.indexOf(' // ');
  if (sep >= 0) {
    out.description = text.slice(sep + 4).trim() || null;
    text = text.slice(0, sep);
  }
  const words = [];
  for (const tok of text.split(/\s+/).filter(Boolean)) {
    if (tok.length > 1 && tok.startsWith('#')) out.project = tok.slice(1);
    else if (tok.length > 1 && tok.startsWith('@')) out.people.push(tok.slice(1));
    else if (tok.length > 1 && tok.startsWith('+')) out.tags.push(tok.slice(1).toLowerCase());
    else if (/^kind:/i.test(tok)) {
      const k = tok.slice(5).toLowerCase();
      const kind = KIND_ALIASES[k] || (KINDS.includes(k) ? k : null);
      if (kind) out.kind = kind;
      else out.errors.push(`Unknown kind "${k}"`);
    } else if (/^status:/i.test(tok)) {
      const s = tok.slice(7).toLowerCase();
      if (STATUSES.includes(s)) out.status = s;
      else out.errors.push(`Unknown status "${s}"`);
    } else if (tok.startsWith('!') && tok.includes(':')) {
      const m = IMPACT_RE.exec(tok);
      if (!m) {
        out.errors.push(`Could not read impact "${tok}" (try !metric:820>310ms)`);
        continue;
      }
      const n = (s) => (s === undefined ? null : Number(s.replace(/,/g, '')));
      const baseline = m[3] !== undefined ? n(m[2]) : null;
      const result = m[3] !== undefined ? n(m[3]) : n(m[2]);
      out.impact = {
        metric: m[1].replace(/[-_]+/g, ' ').trim(),
        baseline,
        result,
        unit: m[4] || null,
        direction: baseline !== null && result < baseline ? 'down' : 'up',
      };
    } else words.push(tok);
  }
  out.title = words.join(' ').trim();
  if (!out.title) out.errors.push('Add a title');
  return out;
}

/** Best match by slug: exact, then prefix, then word-prefix. */
export function matchByName(token, items, getName = (x) => x.name) {
  const t = slugify(token);
  if (!t) return null;
  return (
    items.find((x) => slugify(getName(x)) === t) ||
    items.find((x) => slugify(getName(x)).startsWith(t)) ||
    items.find((x) => slugify(getName(x)).split('-').some((w) => w.startsWith(t))) ||
    null
  );
}

export function matchTag(token, tags) {
  const t = slugify(token);
  return tags.find((x) => x.key === t) || tags.find((x) => x.key.startsWith(t)) || tags.find((x) => slugify(x.label).startsWith(t)) || null;
}

/** Turns "checkout-v2" into "Checkout v2" for new projects/people. */
export function nameFromToken(token) {
  const s = String(token).replace(/[-_]+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The token under the cursor, for autocomplete. */
export function tokenAt(text, caret) {
  const before = text.slice(0, caret);
  const m = /(^|\s)([#@+]|kind:|status:)([^\s]*)$/i.exec(before);
  if (!m) return null;
  return { trigger: m[2].toLowerCase(), query: m[3], start: caret - m[3].length - m[2].length };
}
