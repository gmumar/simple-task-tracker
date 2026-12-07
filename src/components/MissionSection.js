'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { Plus, ChevronRight } from 'lucide-react';
import { getDashboard } from '@/actions/insights';
import { getPortfolio, createProject } from '@/actions/projects';
import { markRemeasured } from '@/actions/entries';
import { formatImpact, toDate, initials, L6_DIMENSIONS } from '@/lib/constants';
import { useApp, useData, Avatars, errorMessage } from './ui';
import Sheet from './Sheet';
import { Icon } from './icons';
import Coverage from './Coverage';
import ExportPanel from './ExportPanel';
import ProjectForm from './ProjectForm';
import styles from './Tracker.module.css';

const quarterLabel = (q) => q.replace('-', ' ');

/**
 * The L6 half of Stats. Same stat cards and popups as the status counts above it,
 * so "how am I doing" and "how close am I to L6" read as one page.
 */
export default function MissionSection({ from, to }) {
  const app = useApp();
  const router = useRouter();
  const { data } = useData(() => getDashboard());
  const { data: portfolio } = useData(() => getPortfolio());
  const [sheet, setSheet] = useState(null);
  const rootRef = useRef(null);
  const loaded = !!data;

  // The week page links here with #l6.
  useEffect(() => {
    if (loaded && window.location.hash === '#l6') rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [loaded]);

  if (!data) return null;
  const { supporters, gap, remeasures, flags } = data;
  const covered = gap.l6.filter((r) => r.counts[gap.current] > 0).length;
  const diffs = gap.lp.filter((r) => r.diff);
  const diffCovered = diffs.filter((r) => r.counts[gap.current] > 0).length;
  const attention = flags.needsImpact.length + flags.winsNoWitness.length + flags.scopeNotApproved.length + remeasures.length;
  const close = () => setSheet(null);

  const cards = [
    {
      id: 'supporters',
      value: supporters.count,
      of: supporters.target,
      icon: 'supporters',
      label: 'L6+ supporters',
      color: 'var(--status-progress)',
    },
    { id: 'coverage', icon: 'dimensions', value: covered, of: gap.l6.length, label: `L6 dimensions · ${quarterLabel(gap.current)}`, color: 'var(--status-open)' },
    { id: 'coverage', icon: 'lps', value: diffCovered, of: diffs.length, label: `Key LPs · ${quarterLabel(gap.current)}`, color: 'var(--accent-color)' },
    {
      id: 'attention',
      value: attention,
      icon: 'attention',
      label: 'Needs attention',
      color: attention ? 'var(--status-win)' : 'var(--status-complete)',
    },
  ];

  return (
    <div className={styles.missionSection} id="l6" ref={rootRef}>
      <div className={styles.sectionHead}>
        <div>
          <div className={styles.sectionTitle}>
            <Icon name="dimensions" size={17} style={{ marginRight: '0.4rem', verticalAlign: '-3px' }} />
            Toward L6
          </div>
          <div className={styles.sectionSub}>Who has seen your work, what it covers, and what to fix next. Not tied to the dates above.</div>
        </div>
        <button className={styles.rangePresetBtn} onClick={() => setSheet('export')} title="Promo doc, LP view, supporter list or 1:1 notes">
          <Icon name="promo" size={13} /> Write promo doc
        </button>
      </div>

      <div className={styles.missionGrid}>
        {cards.map((c, i) => (
          <div
            key={i}
            className={styles.statCard}
            style={{ borderBottom: `4px solid ${c.color}`, cursor: 'pointer', padding: '1.75rem 1rem' }}
            onClick={() => setSheet(c.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setSheet(c.id)}
          >
            <div className={styles.missionValue} style={{ color: c.color }}>
              {c.value}
              {c.of !== undefined && <span className={styles.missionOf}>/{c.of}</span>}
            </div>
            <div className={styles.statLabel}>
              <Icon name={c.icon} size={13} style={{ color: c.color }} /> {c.label}
            </div>
          </div>
        ))}
      </div>

      <div className={styles.sectionHead} style={{ marginTop: '2.5rem' }}>
        <div>
          <div className={styles.sectionTitle}>
            <Icon name="project" size={17} style={{ marginRight: '0.4rem', verticalAlign: '-3px' }} />
            Projects
          </div>
          <div className={styles.sectionSub}>The 3–5 big pieces of work your promo doc is built on. Link tasks to them with “+ Project”.</div>
        </div>
        <Link href="/projects" className={styles.rangePresetBtn}>
          <Icon name="project" size={13} /> All projects
        </Link>
      </div>
      <div className={styles.projectGrid}>
        {(portfolio?.rows || []).map((p) => (
          <div key={p.id} className={styles.projectCard} onClick={() => router.push(`/projects/${p.id}`)} role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && router.push(`/projects/${p.id}`)}>
            <div className={styles.taskTitle} style={{ marginBottom: '0.4rem' }}>
              {p.name}
            </div>
            <div className={styles.taskMeta}>
              <span className={styles.taskPill}>{p.scope}</span>
              <span className={styles.taskPill}>{p.status}</span>
              <span className={styles.taskCount}>
                {p.taskCount} task{p.taskCount === 1 ? '' : 's'} · {p.winCount} win{p.winCount === 1 ? '' : 's'}
              </span>
            </div>
            <div className={styles.projectStats}>
              <span title="Impacts">
                <Icon name="impact" size={12} /> {p.impactCount}
              </span>
              <span title={p.dims.map((k) => L6_DIMENSIONS.find((d) => d.key === k)?.label).join(', ') || 'No L6 dimensions yet'}>
                <Icon name="dimensions" size={12} /> {p.dims.length}/{portfolio.l6Count}
              </span>
              <span style={{ flex: 1 }} />
              <Avatars people={p.people} max={4} />
            </div>
            {!p.scope_approved_at && (
              <span className={styles.taskPrompt} style={{ '--prompt-color': 'var(--status-win)', marginTop: '0.6rem', marginBottom: 0 }}>
                <Icon name="scope" size={11} /> Confirm scope with manager
              </span>
            )}
          </div>
        ))}
        <button className={`${styles.projectCard} ${styles.projectAdd}`} onClick={() => setSheet('newProject')}>
          <Plus size={18} /> New project
        </button>
      </div>

      {sheet === 'supporters' && <SupportersSheet s={supporters} onClose={close} />}
      {sheet === 'coverage' && (
        <Sheet title="Coverage" icon="dimensions" kicker="L6 dimensions & Leadership Principles" kickerColor="var(--status-open)" width={980} onClose={close}>
          <Coverage />
        </Sheet>
      )}
      {sheet === 'attention' && <AttentionSheet data={data} onClose={close} />}
      {sheet === 'export' && (
        <Sheet title="Write promo doc" icon="promo" kicker="Uses the dates above" width={900} onClose={close}>
          <ExportPanel initialFrom={from} initialTo={to} />
        </Sheet>
      )}
      {sheet === 'newProject' && (
        <Sheet title="New project" icon="project" onClose={close}>
          <ProjectForm
            submitLabel="Create project"
            onCancel={close}
            onSubmit={async (f) => {
              try {
                await createProject(f);
                close();
                app.refresh();
                app.reloadLookups();
              } catch (e) {
                app.toast(errorMessage(e), { tone: 'error' });
              }
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

function SupportersSheet({ s, onClose }) {
  return (
    <Sheet
      title={`${s.count} of ${s.target} supporters`}
      icon="supporters"
      kicker="L6+ people who saw a win or a project"
      kickerColor="var(--status-progress)"
      onClose={onClose}
      actions={
        <Link href="/people" className={styles.rangePresetBtn} onClick={onClose}>
          <Icon name="people" size={13} /> All people
        </Link>
      }
    >
      <div className="meter-bar" aria-hidden="true" style={{ marginBottom: 12 }}>
        {Array.from({ length: s.target }).map((_, i) => (
          <span key={i} className={i < s.count ? 'on' : ''} />
        ))}
      </div>
      <div className="small" style={{ marginBottom: 16 }}>
        <strong>{s.teams.length}</strong> team{s.teams.length === 1 ? '' : 's'}
        {s.teams.length > 0 && <span className="muted">: {s.teams.join(', ')}</span>}
      </div>
      {s.supporters.length === 0 ? (
        <div className="empty">No L6+ supporters yet. Open a task and use “+ Who saw it” to add the senior people who saw it.</div>
      ) : (
        <ul className="list">
          {s.supporters.map((p) => (
            <li key={p.id}>
              <span className="avatar avatar-l6">{initials(p.name)}</span>
              <Link href={`/people/${p.id}`} onClick={onClose} style={{ flex: 1 }}>
                {p.name}
              </Link>
              <span className="faint small">
                {p.level}
                {p.team && ` · ${p.team}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {s.stale.length > 0 && (
        <>
          <div className={styles.groupHead} style={{ margin: '1.25rem 0 0.4rem' }}>
            Not seen your work in 90 days
          </div>
          <ul className="list">
            {s.stale.map((p) => (
              <li key={p.id}>
                <Icon name="people" size={14} style={{ color: 'var(--status-win)', verticalAlign: 0 }} />
                <Link href={`/people/${p.id}`} onClick={onClose} style={{ flex: 1 }}>
                  {p.name}
                </Link>
                <span className="faint small">last {p.last_seen ? format(new Date(p.last_seen), 'MMM d') : 'never'}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

/** One list of everything worth fixing. Each row opens the task popup on the right section. */
function AttentionSheet({ data, onClose }) {
  const app = useApp();
  const { remeasures, flags } = data;
  const groups = [
    {
      key: 'remeasure',
      title: 'Re-measure impact',
      hint: 'Was the number still true 30 days later?',
      rows: remeasures.map((i) => ({
        id: i.id,
        text: i.task_title || i.project_name,
        sub: (
          <>
            {formatImpact(i)} · due {format(toDate(i.remeasure_due), 'MMM d')}
            {i.remeasure_due < data.today && <strong style={{ color: 'var(--status-lose)' }}> · overdue</strong>}
          </>
        ),
        open: i.task_id ? () => app.openTask(i.task_id, 'impact') : null,
        extra: (
          <button
            className={styles.rangePresetBtn}
            onClick={async (e) => {
              e.stopPropagation();
              await markRemeasured(i.id);
              app.refresh();
            }}
          >
            <Icon name="remeasure" size={11} /> Still true
          </button>
        ),
      })),
    },
    {
      key: 'impact',
      title: 'Wins with no number',
      hint: 'Add before → after, or who benefited',
      rows: flags.needsImpact.map((t) => ({ id: t.id, text: t.title, sub: t.closed_date && format(new Date(t.closed_date), 'MMM d'), open: () => app.openTask(t.id, 'impact') })),
    },
    {
      key: 'people',
      title: 'Wins nobody saw',
      hint: 'Add who saw it',
      rows: flags.winsNoWitness.map((t) => ({ id: t.id, text: t.title, sub: t.closed_date && format(new Date(t.closed_date), 'MMM d'), open: () => app.openTask(t.id, 'people') })),
    },
    {
      key: 'scope',
      title: 'Projects without scope approval',
      hint: 'Confirm with your manager it is L6 scope',
      rows: flags.scopeNotApproved.map((p) => ({ id: p.id, text: p.name, sub: p.scope, href: `/projects/${p.id}` })),
    },
  ].filter((g) => g.rows.length);

  return (
    <Sheet title="Needs attention" icon="attention" kicker="Small fixes that make your case stronger" kickerColor="var(--status-win)" onClose={onClose}>
      {groups.length === 0 ? (
        <div className="empty">Nothing to fix. Every win has a number and a witness.</div>
      ) : (
        groups.map((g) => (
          <div key={g.key} style={{ marginBottom: '1.25rem' }}>
            <div className={styles.groupHead}>
              <span>
                <Icon name={g.key} size={13} style={{ marginRight: '0.4rem' }} />
                {g.title} · {g.rows.length}
              </span>
            </div>
            <div className={styles.groupHint} style={{ margin: '0.15rem 0 0.5rem' }}>
              {g.hint}
            </div>
            <div className={styles.attentionList}>
              {g.rows.slice(0, 10).map((r) => {
                const body = (
                  <>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className={styles.attentionTitle}>{r.text}</div>
                      {r.sub && <div className={styles.groupHint}>{r.sub}</div>}
                    </div>
                    {r.extra}
                    <ChevronRight size={16} style={{ opacity: 0.4 }} aria-hidden="true" />
                  </>
                );
                return r.href ? (
                  <Link key={r.id} href={r.href} className={styles.attentionRow} onClick={onClose}>
                    {body}
                  </Link>
                ) : (
                  <div key={r.id} className={styles.attentionRow} onClick={r.open || undefined} role={r.open ? 'button' : undefined} tabIndex={r.open ? 0 : undefined}>
                    {body}
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </Sheet>
  );
}
