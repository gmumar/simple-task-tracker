'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Download, Upload, BarChart3, CalendarDays, Inbox, ChevronLeft } from 'lucide-react';
import { updateTaskStatus, deleteTask, restoreTask } from '@/actions/tasks';
import { getAllTags } from '@/actions/entries';
import { listProjectsBasic } from '@/actions/projects';
import { listPeople } from '@/actions/people';
import { inboxCount } from '@/actions/inbox';
import { getPulse } from '@/actions/insights';
import { AppContext, errorMessage } from './ui';
import ThemeToggle from './ThemeToggle';
import SpaceBackground from './SpaceBackground';
import TaskModal from './TaskModal';
import Sheet from './Sheet';
import InboxPanel from './InboxPanel';
import styles from './Tracker.module.css';

// Projects and People open from Stats, inside the same card, with a back button.
const SUB_PAGES = [
  { prefix: '/projects', title: 'Projects' },
  { prefix: '/people', title: 'People' },
];
function subPageFor(path) {
  const n = SUB_PAGES.find((x) => path === x.prefix || path.startsWith(`${x.prefix}/`));
  if (!n) return null;
  return path === n.prefix ? { title: n.title, back: '/stats', backLabel: 'Stats' } : { title: n.title, back: n.prefix, backLabel: n.title, detail: true };
}

export default function AppShell({ children }) {
  const pathname = usePathname();
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [modal, setModal] = useState(null);
  const [lookups, setLookups] = useState({ tags: [], projects: [], people: [] });
  const [attention, setAttention] = useState({ inbox: 0, remeasure: 0, pulse: null });
  const [bgTasks, setBgTasks] = useState([]);
  const [inboxOpen, setInboxOpen] = useState(false);
  const fileInputRef = useRef(null);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const toast = useCallback((message, { tone, action, duration = 4000 } = {}) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-3), { id, message, tone, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), duration);
  }, []);

  const reloadLookups = useCallback(async () => {
    const [tags, projects, people] = await Promise.all([getAllTags(), listProjectsBasic(), listPeople()]);
    setLookups({ tags, projects, people });
  }, []);

  useEffect(() => {
    reloadLookups().catch(() => {});
    Promise.all([inboxCount(), getPulse()])
      .then(([inbox, pulse]) => setAttention({ inbox, remeasure: pulse.remeasuresDue, pulse }))
      .catch(() => {});
  }, [version, reloadLookups]);

  const openTask = useCallback((taskId, section = null) => setModal({ taskId, section }), []);
  const openNew = useCallback((weekStart) => setModal({ taskId: null, weekStart }), []);
  const closeModal = useCallback(() => setModal(null), []);
  const openInbox = useCallback(() => setInboxOpen(true), []);

  const changeStatus = useCallback(
    async (task, status) => {
      try {
        await updateTaskStatus(task.id, status);
        refresh();
      } catch (e) {
        toast(errorMessage(e), { tone: 'error' });
      }
    },
    [refresh, toast]
  );

  const deleteWithUndo = useCallback(
    async (task) => {
      await deleteTask(task.id);
      refresh();
      toast(`Deleted “${task.title}”`, {
        duration: 7000,
        action: {
          label: 'Undo',
          onClick: async () => {
            await restoreTask(task.id);
            refresh();
          },
        },
      });
    },
    [refresh, toast]
  );

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch('/api/db/import', { method: 'POST', body: formData });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to import database.');
      toast(`Imported. Your previous database was backed up as ${body.backup}. Reloading…`);
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      toast(errorMessage(err), { tone: 'error', duration: 8000 });
    }
    e.target.value = '';
  };

  const ctx = useMemo(
    () => ({ version, refresh, toast, openTask, openNew, openInbox, changeStatus, deleteWithUndo, reloadLookups, setBgTasks, attention, ...lookups }),
    [version, refresh, toast, openTask, openNew, openInbox, changeStatus, deleteWithUndo, reloadLookups, attention, lookups]
  );

  const sub = subPageFor(pathname);
  const tabs = [
    { href: '/', title: 'Week View', icon: CalendarDays, active: pathname === '/' },
    {
      href: '/stats',
      title: attention.remeasure ? `Stats View · ${attention.remeasure} impact re-measures due` : 'Stats View',
      icon: BarChart3,
      active: pathname === '/stats' || !!sub,
      badge: attention.remeasure,
    },
  ];

  return (
    <AppContext.Provider value={ctx}>
      <main className={styles.container}>
        <SpaceBackground tasks={bgTasks} />
        <header className={styles.header}>
          <nav className={styles.actions} aria-label="Main">
            {tabs.map(({ href, title, icon: Icon, active, badge }) => (
              <Link
                key={href}
                href={href}
                className={`${styles.iconButton} ${styles.navIconWrap} ${active ? styles.iconButtonActive : ''}`}
                title={title}
                aria-label={title}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={20} />
                {badge > 0 && <span className={styles.navBadge}>{badge}</span>}
              </Link>
            ))}
          </nav>
        </header>

        <div className={styles.systemActions}>
          <button onClick={openInbox} className={`${styles.iconButton} ${styles.navIconWrap}`} title="Inbox: work your local collectors found">
            <Inbox size={20} />
            {attention.inbox > 0 && <span className={styles.navBadge}>{attention.inbox}</span>}
          </button>
          <button onClick={() => (window.location.href = '/api/db/export')} className={styles.iconButton} title="Export Database">
            <Download size={20} />
          </button>
          <button onClick={() => fileInputRef.current?.click()} className={styles.iconButton} title="Import Database (your current one is backed up first)">
            <Upload size={20} />
          </button>
          <input type="file" ref={fileInputRef} onChange={handleImport} style={{ display: 'none' }} accept=".sqlite,.db" />
          <ThemeToggle />
        </div>

        {sub ? (
          <div style={{ padding: '1rem 1rem 3rem' }}>
            <div className={styles.mainCard}>
              <div className={styles.navRow}>
                <Link href={sub.back} className={styles.navButton} aria-label={`Back to ${sub.backLabel}`} title={`Back to ${sub.backLabel}`}>
                  <ChevronLeft size={20} />
                </Link>
                <span className={`${styles.currentWeek} ${styles.subTitle} ${sub.detail ? styles.subTitleCrumb : ''}`}>
                  {sub.detail ? <Link href={sub.back}>{sub.title}</Link> : sub.title}
                </span>
              </div>
              <div className={`${styles.subBody} l6`}>{children}</div>
            </div>
          </div>
        ) : (
          children
        )}
      </main>

      {inboxOpen && (
        <Sheet title="Inbox" icon="inbox" kicker={attention.inbox ? `${attention.inbox} new` : 'All caught up'} width={820} onClose={() => setInboxOpen(false)}>
          <InboxPanel />
        </Sheet>
      )}

      {modal && <TaskModal taskId={modal.taskId} weekStart={modal.weekStart} section={modal.section} onClose={closeModal} />}

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone === 'error' ? 'error' : ''}`} role={t.tone === 'error' ? 'alert' : 'status'}>
            <span>{t.message}</span>
            {t.action && (
              <button
                onClick={() => {
                  t.action.onClick();
                  setToasts((x) => x.filter((y) => y.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}
