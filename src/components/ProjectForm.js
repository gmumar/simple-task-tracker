'use client';
import { useState } from 'react';
import { format } from 'date-fns';
import { PROJECT_SCOPES, PROJECT_STATUSES } from '@/lib/constants';
import { Field } from './ui';

export default function ProjectForm({ initial = {}, onSubmit, onCancel, submitLabel = 'Save' }) {
  const [f, setF] = useState({
    name: initial.name || '',
    summary: initial.summary || '',
    scope: initial.scope || 'team',
    status: initial.status || 'active',
    startDate: initial.start_date || format(new Date(), 'yyyy-MM-dd'),
    endDate: initial.end_date || '',
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(f);
      }}
    >
      <Field label="Name" full>
        <input className="input" value={f.name} onChange={set('name')} required />
      </Field>
      <Field label="Summary (the one-paragraph pitch)" full>
        <textarea className="textarea" value={f.summary} onChange={set('summary')} />
      </Field>
      <Field label="Scope">
        <select className="select" value={f.scope} onChange={set('scope')}>
          {PROJECT_SCOPES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <Field label="Status">
        <select className="select" value={f.status} onChange={set('status')}>
          {PROJECT_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <Field label="Start">
        <input className="input" type="date" value={f.startDate} onChange={set('startDate')} />
      </Field>
      <Field label="End">
        <input className="input" type="date" value={f.endDate} onChange={set('endDate')} />
      </Field>
      <div className="full dialog-actions">
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button className="btn btn-primary">{submitLabel}</button>
      </div>
    </form>
  );
}
