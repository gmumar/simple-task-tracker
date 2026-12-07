'use client';
import { useState, useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, CheckCircle2, XCircle, Ban, Trophy, Undo2, Plus, Trash2, Play } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { format, addWeeks, subWeeks, startOfWeek, differenceInDays } from 'date-fns';
import { getTasksForWeek } from '@/actions/tasks';
import { formatImpact, SENIOR_KINDS } from '@/lib/constants';
import { Icon } from './icons';
import { useApp, useData, isTypingTarget, overlayOpen } from './ui';
import styles from './Tracker.module.css';
import { motion, AnimatePresence } from 'framer-motion';

const statuses = [
  { id: 'open', label: 'Open', color: 'var(--status-open)' },
  { id: 'complete', label: 'Complete', color: 'var(--status-complete)' },
  { id: 'win', label: 'Win', color: 'var(--status-win)' },
  { id: 'lose', label: 'Lose', color: 'var(--status-lose)' },
  { id: 'cancelled', label: 'Cancelled', color: 'var(--status-cancelled)' },
];

const getStatusColor = (status) => {
  switch (status) {
    case 'win': return 'var(--status-win)';
    case 'lose': return 'var(--status-lose)';
    case 'cancelled': return 'var(--status-cancelled)';
    case 'complete': return 'var(--status-complete)';
    case 'open': return 'var(--status-open)';
    case 'in-progress': return '#af52de';
    default: return 'var(--text-secondary)';
  }
};

/**
 * Nudges a card can show, the same rules as "Needs attention" on Stats:
 * a Win with no number, a Win nobody saw, or a Lose with no lessons.
 */
function promptsFor(task) {
  const out = [];
  if (task.status === 'win') {
    if (!SENIOR_KINDS.includes(task.kind) && !task.impacts.length && !task.witnesses.some((w) => w.role === 'beneficiary')) {
      out.push({ section: 'impact', label: 'Add impact', color: 'var(--status-win)' });
    }
    if (!task.witnesses.length) out.push({ section: 'people', label: 'Add who saw it', color: 'var(--status-progress)' });
  }
  const l = task.lessons;
  if (task.status === 'lose' && !(l && (l.what || l.cause || l.change))) {
    out.push({ section: 'lessons', label: 'Add lessons', color: 'var(--status-lose)' });
  }
  return out;
}

const variants = {
  enter: (direction) => ({ x: direction > 0 ? 1000 : -1000, opacity: 0 }),
  center: { zIndex: 1, x: 0, opacity: 1 },
  exit: (direction) => ({ zIndex: 0, x: direction < 0 ? 1000 : -1000, opacity: 0 }),
};

export default function WeekView() {
  const app = useApp();
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [direction, setDirection] = useState(0);
  const weekStart = format(startOfWeek(currentDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const { data } = useData(() => getTasksForWeek(weekStart), [weekStart]);
  const tasks = useMemo(() => data || [], [data]);
  const { setBgTasks, openNew, openTask, openInbox, changeStatus, deleteWithUndo, attention } = app;
  const router = useRouter();

  useEffect(() => {
    if (data) setBgTasks(data);
  }, [data, setBgTasks]);

  const isAtCurrentWeek = useMemo(() => {
    const viewedWeekStart = startOfWeek(currentDate, { weekStartsOn: 1 }).getTime();
    const todayWeekStart = startOfWeek(new Date(), { weekStartsOn: 1 }).getTime();
    return viewedWeekStart >= todayWeekStart;
  }, [currentDate]);

  const handlePrevWeek = () => {
    setDirection(-1);
    setCurrentDate((d) => subWeeks(d, 1));
  };

  const handleNextWeek = () => {
    if (isAtCurrentWeek) return;
    setDirection(1);
    setCurrentDate((d) => addWeeks(d, 1));
  };

  // Old links: ?new=1 opens the add popup, ?inbox=1 the inbox.
  useEffect(() => {
    const q = window.location.search;
    if (q.includes('new=1') || q.includes('inbox=1')) window.history.replaceState(null, '', '/');
    if (q.includes('new=1')) openNew(weekStart);
    if (q.includes('inbox=1')) openInbox();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isTypingTarget(e.target) || overlayOpen() || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') handlePrevWeek();
      if (e.key === 'ArrowRight') handleNextWeek();
      if (e.key === 'n') {
        e.preventDefault();
        openNew(weekStart);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const tasksByStatus = useMemo(() => {
    const groups = { open: [], win: [], lose: [], complete: [], cancelled: [] };
    tasks.forEach((task) => {
      const groupKey = task.status === 'in-progress' ? 'open' : task.status;
      if (groups[groupKey]) groups[groupKey].push(task);
    });
    Object.keys(groups).forEach((key) => groups[key].sort((a, b) => a.created_at - b.created_at));
    return groups;
  }, [tasks]);

  const stop = (fn) => (e) => {
    e.stopPropagation();
    fn();
  };

  return (
    <>
      <div style={{ position: 'relative', overflow: 'hidden', padding: '1rem 1rem 5.5rem 1rem' }}>
        <AnimatePresence initial={false} custom={direction} mode="popLayout">
          <motion.div
            key={weekStart}
            custom={direction}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ x: { type: 'spring', stiffness: 300, damping: 30 }, opacity: { duration: 0.2 } }}
            className={styles.mainCard}
            style={{ position: 'relative' }}
          >
            <div className={styles.navRow}>
              <button onClick={handlePrevWeek} className={styles.navButton} aria-label="Previous Week">
                <ChevronLeft size={20} />
              </button>
              <div className={styles.weekTitle}>
                <span className={styles.currentWeek}>Week of {format(startOfWeek(currentDate, { weekStartsOn: 1 }), 'MMM do, yyyy')}</span>
                {attention.pulse && (
                  <Link href="/stats#l6" className={styles.pulse} title="See your L6 progress on Stats">
                    <span>
                      <Icon name="supporters" size={12} /> <strong>{attention.pulse.supporters}</strong>/{attention.pulse.target} L6+ supporters
                    </span>
                    <span>
                      <Icon name="dimensions" size={12} /> <strong>{attention.pulse.dims}</strong>/{attention.pulse.dimsTotal} L6 dimensions this quarter
                    </span>
                    {attention.pulse.toFix > 0 && (
                      <span className={styles.pulseFix}>
                        <Icon name="attention" size={12} /> <strong>{attention.pulse.toFix}</strong> to fix
                      </span>
                    )}
                  </Link>
                )}
              </div>
              <button onClick={handleNextWeek} className={styles.navButton} aria-label="Next Week" disabled={isAtCurrentWeek}>
                <ChevronRight size={20} />
              </button>
            </div>

            {attention.inbox > 0 && (
              <button className={styles.inboxBanner} onClick={openInbox}>
                <Icon name="inbox" size={16} style={{ color: 'var(--accent-color)', verticalAlign: 0 }} />
                <span style={{ flex: 1 }}>
                  <strong>{attention.inbox}</strong> thing{attention.inbox === 1 ? '' : 's'} you did may be missing from your tasks
                </span>
                <span style={{ opacity: 0.6 }}>Review →</span>
              </button>
            )}

            <div className={styles.board}>
              {statuses.map((status) => (
                <div key={status.id} className={styles.column}>
                  <div className={styles.columnHeader} style={{ '--column-color': status.color }}>
                    <span className={styles.columnTitle}>{status.label}</span>
                    <span className={styles.columnCount}>{tasksByStatus[status.id].length}</span>
                  </div>

                  <div className={styles.columnTasks}>
                    <AnimatePresence mode="popLayout">
                      {tasksByStatus[status.id].length === 0 ? (
                        <motion.div
                          key="empty"
                          layout
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 0.3 }}
                          exit={{ opacity: 0 }}
                          style={{ textAlign: 'center', padding: '2rem', fontSize: '0.8rem', fontStyle: 'italic', width: '100%' }}
                        >
                          No tasks
                        </motion.div>
                      ) : (
                        tasksByStatus[status.id].map((task) => {
                          const isInProgress = task.status === 'in-progress';
                          const isClosed = task.status !== 'open' && !isInProgress;
                          const statusColor = getStatusColor(task.status);
                          const prompts = promptsFor(task);
                          const hasMeta = task.project || task.tags.length || task.witnesses.length || task.artifacts.length;
                          return (
                            <motion.div
                              key={task.id}
                              layout
                              initial={{ opacity: 0, scale: 0.8, y: 10 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.8, y: 20 }}
                              transition={{ layout: { type: 'spring', stiffness: 300, damping: 30 }, opacity: { duration: 0.2 }, scale: { duration: 0.2 } }}
                              className={`${styles.taskCard} ${isInProgress ? styles.taskCardInProgress : ''}`}
                              style={{ '--status-color': statusColor }}
                              onClick={() => openTask(task.id)}
                            >
                              <div className={styles.cardMain}>
                                <div className={styles.taskTitle}>{task.title}</div>
                                {task.description && <div className={styles.taskDescription}>{task.description}</div>}
                                {task.impacts[0] && (
                                  <div className={styles.taskImpact}>
                                    <Icon name="impact" size={12} style={{ marginRight: '0.3rem' }} />
                                    {formatImpact(task.impacts[0])}
                                    {task.impacts.length > 1 && <span style={{ opacity: 0.6 }}> +{task.impacts.length - 1}</span>}
                                  </div>
                                )}
                                {prompts.length > 0 && (
                                  <div className={styles.taskPrompts}>
                                    {prompts.map((p) => (
                                      <button key={p.section} className={styles.taskPrompt} style={{ '--prompt-color': p.color }} onClick={stop(() => openTask(task.id, p.section))}>
                                        <Icon name={p.section} size={11} /> {p.label}
                                      </button>
                                    ))}
                                  </div>
                                )}
                                {hasMeta ? (
                                  <div className={styles.taskMeta}>
                                    {task.project && (
                                      <span
                                        className={`${styles.taskPill} ${styles.taskPillLink}`}
                                        title="Open project"
                                        role="link"
                                        onClick={stop(() => router.push(`/projects/${task.project.id}`))}
                                      >
                                        <Icon name="project" size={11} /> {task.project.name}
                                      </span>
                                    )}
                                    {task.tags.length > 0 && (
                                      <span className={styles.taskCount} title={task.tags.map((t) => t.label).join(', ')}>
                                        <Icon name="tags" size={11} /> {task.tags.length}
                                      </span>
                                    )}
                                    {task.witnesses.length > 0 && (
                                      <span className={styles.taskCount} title={task.witnesses.map((w) => w.name).join(', ')}>
                                        <Icon name="people" size={11} /> {task.witnesses.length}
                                      </span>
                                    )}
                                    {task.artifacts.length > 0 && (
                                      <span className={styles.taskCount} title={task.artifacts.map((a) => a.title).join(', ')}>
                                        <Icon name="links" size={11} /> {task.artifacts.length}
                                      </span>
                                    )}
                                  </div>
                                ) : null}
                                <div className={styles.taskDate}>
                                  {isClosed ? (
                                    <>
                                      {format(new Date(task.created_at), 'MMM do')} → {format(new Date(task.closed_date), 'MMM do')} (
                                      {differenceInDays(new Date(task.closed_date), new Date(task.created_at))} days)
                                    </>
                                  ) : (
                                    <>{format(new Date(task.created_at), 'MMM do')}</>
                                  )}
                                </div>
                              </div>

                              <div className={styles.taskActionsSide}>
                                {!isClosed ? (
                                  <>
                                    <button
                                      className={`${styles.taskBtn} ${isInProgress ? styles.btnInProgressActive : styles.btnInProgress}`}
                                      onClick={stop(() => changeStatus(task, isInProgress ? 'open' : 'in-progress'))}
                                      title={isInProgress ? 'Stop Progress' : 'Start Progress'}
                                    >
                                      <Play size={14} fill={isInProgress ? 'currentColor' : 'none'} />
                                    </button>
                                    <button className={`${styles.taskBtn} ${styles.btnComplete}`} onClick={stop(() => changeStatus(task, 'complete'))} title="Complete">
                                      <CheckCircle2 size={14} />
                                    </button>
                                    <button className={`${styles.taskBtn} ${styles.btnWin}`} onClick={stop(() => changeStatus(task, 'win'))} title="Win">
                                      <Trophy size={14} />
                                    </button>
                                    <button className={`${styles.taskBtn} ${styles.btnLose}`} onClick={stop(() => changeStatus(task, 'lose'))} title="Lose">
                                      <XCircle size={14} />
                                    </button>
                                    <button className={`${styles.taskBtn} ${styles.btnCancel}`} onClick={stop(() => changeStatus(task, 'cancelled'))} title="Cancel">
                                      <Ban size={14} />
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button className={`${styles.taskBtn} ${styles.btnReopen}`} onClick={stop(() => changeStatus(task, 'open'))} title="Reopen">
                                      <Undo2 size={14} />
                                    </button>
                                    {task.status === 'cancelled' && (
                                      <button className={`${styles.taskBtn} ${styles.btnDelete}`} onClick={stop(() => deleteWithUndo(task))} title="Delete">
                                        <Trash2 size={14} />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </motion.div>
                          );
                        })
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>

        <button className={styles.fab} onClick={() => openNew(weekStart)} title="Add New Task (n)">
          <Plus size={32} />
        </button>
      </div>
    </>
  );
}
