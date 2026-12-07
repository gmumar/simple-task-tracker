'use client';
import { useState } from 'react';
import { format, subDays, subYears, startOfDay, endOfDay, parseISO } from 'date-fns';
import { Calendar as CalendarIcon, Copy, CheckCircle } from 'lucide-react';
import { getStats } from '@/actions/insights';
import { formatImpact } from '@/lib/constants';
import { useApp, useData } from '@/components/ui';
import MissionSection from '@/components/MissionSection';
import { Icon } from '@/components/icons';
import styles from '@/components/Tracker.module.css';

const EMPTY = { win: { count: 0, tasks: [] }, lose: { count: 0, tasks: [] }, cancelled: { count: 0, tasks: [] }, complete: { count: 0, tasks: [] }, totalCreated: 0 };

const getStatusLabel = (status) => ({ win: 'Wins', lose: 'Losses', cancelled: 'Cancelled', complete: 'Completed' })[status] || status;

/** One review bullet: "Dec 7th: title - details (p99 latency 820 → 310 ms (−62%))". */
function bullet(t) {
  const date = format(new Date(t.closed_date), 'MMM do');
  const desc = t.description ? ` - ${t.description}` : '';
  const impact = t.impacts?.length ? ` (${t.impacts.map(formatImpact).join('; ')})` : '';
  return `${date}: ${t.title}${desc}${impact}`;
}

export default function StatsPage() {
  const app = useApp();
  const [startDate, setStartDate] = useState(() => format(subDays(new Date(), 7), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [detailStatus, setDetailStatus] = useState(null);
  const [copied, setCopied] = useState(false);
  // Dates are parsed as local days and sent as local-time bounds.
  const { data, loading } = useData(() => getStats(startOfDay(parseISO(startDate)).getTime(), endOfDay(parseISO(endDate)).getTime()), [startDate, endDate]);
  const stats = data || EMPTY;

  const handleCopy = () => {
    if (!detailStatus) return;
    navigator.clipboard.writeText(stats[detailStatus].tasks.map(bullet).join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div style={{ padding: '1rem 1rem 3rem' }}>
      <div className={styles.mainCard} style={{ minHeight: '400px' }}>
        <div className={styles.navRow}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <CalendarIcon size={20} style={{ opacity: 0.5 }} />
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Performance Lookup</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="date"
                className={styles.input}
                style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                value={startDate}
                onChange={(e) => e.target.value && setStartDate(e.target.value)}
                aria-label="From"
              />
              <span style={{ opacity: 0.3 }}>to</span>
              <input
                type="date"
                className={styles.input}
                style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                value={endDate}
                onChange={(e) => e.target.value && setEndDate(e.target.value)}
                aria-label="To"
              />
            </div>
            <div className={styles.rangePresets}>
              <button
                type="button"
                className={styles.rangePresetBtn}
                onClick={() => {
                  setStartDate(format(subDays(new Date(), 6), 'yyyy-MM-dd'));
                  setEndDate(format(new Date(), 'yyyy-MM-dd'));
                }}
              >
                Last week from today
              </button>
              <button
                type="button"
                className={styles.rangePresetBtn}
                onClick={() => {
                  setStartDate(format(subYears(new Date(), 1), 'yyyy-MM-dd'));
                  setEndDate(format(new Date(), 'yyyy-MM-dd'));
                }}
              >
                Last year from today
              </button>
            </div>
          </div>
        </div>

        <div className={styles.totalCreatedCard}>
          <div className={styles.totalCreatedValue}>{stats.totalCreated || 0}</div>
          <div className={styles.statLabel}>
            <Icon name="created" size={13} /> Total Tasks Created
          </div>
        </div>

        <div className={styles.statsGrid} style={{ padding: '2.5rem' }}>
          {['win', 'complete', 'lose', 'cancelled'].map((status) => (
            <div
              key={status}
              className={styles.statCard}
              style={{ borderBottom: `4px solid var(--status-${status})`, cursor: 'pointer' }}
              onClick={() => setDetailStatus(status)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setDetailStatus(status)}
            >
              <div className={styles.statValue} style={{ color: `var(--status-${status})`, textShadow: `0 0 20px var(--status-${status})44` }}>
                {stats[status]?.count || 0}
              </div>
              <div className={styles.statLabel}>
                <Icon name={status} size={13} style={{ color: `var(--status-${status})` }} /> {getStatusLabel(status)}
              </div>
            </div>
          ))}
        </div>

        {loading && !data && <div style={{ textAlign: 'center', padding: '2rem', opacity: 0.5 }}>Updating stats...</div>}

        <MissionSection from={startDate} to={endDate} />

        {detailStatus && (
          <div className={styles.modalOverlay} onClick={() => setDetailStatus(null)} data-overlay>
            <div className={`${styles.modalContent} glass`} onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
              <div className={styles.modalHeader}>
                <div>
                  <div className={styles.taskDate} style={{ color: `var(--status-${detailStatus})` }}>
                    <Icon name={detailStatus} size={12} /> {getStatusLabel(detailStatus)}
                  </div>
                  <h2 className={styles.taskTitle}>Task Details</h2>
                </div>
                <button onClick={handleCopy} className={styles.iconButton} title="Copy as review bullets" style={{ color: copied ? 'var(--status-complete)' : 'inherit' }}>
                  {copied ? <CheckCircle size={20} /> : <Copy size={20} />}
                </button>
              </div>

              <div style={{ maxHeight: '400px', overflowY: 'auto', margin: '1.5rem 0', paddingRight: '0.5rem' }}>
                {stats[detailStatus].tasks.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                    {stats[detailStatus].tasks.map((task) => (
                      <div
                        key={task.id}
                        onClick={() => {
                          setDetailStatus(null);
                          app.openTask(task.id);
                        }}
                        title="Open task"
                        style={{
                          padding: '1rem',
                          background: 'var(--tint-2)',
                          borderRadius: '12px',
                          borderLeft: `3px solid var(--status-${detailStatus})`,
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>{task.title}</div>
                        {task.description && <div style={{ fontSize: '0.85rem', opacity: 0.7, marginTop: '0.2rem' }}>{task.description}</div>}
                        {task.impacts?.map((i) => (
                          <div key={i.id} className={styles.detailImpact}>
                            <Icon name="impact" size={12} /> {formatImpact(i)}
                          </div>
                        ))}
                        <div style={{ fontSize: '0.75rem', opacity: 0.5, marginTop: '0.4rem' }}>{format(new Date(task.closed_date), 'MMM do, h:mm a')}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ textAlign: 'center', opacity: 0.5 }}>No tasks found for this status.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
