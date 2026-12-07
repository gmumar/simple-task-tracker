'use client';
import { useState } from 'react';
import { LEVELS, RELATIONSHIPS } from '@/lib/constants';
import { Field } from './ui';

export default function PersonForm({ initial = {}, onSubmit, onCancel, submitLabel = 'Save' }) {
  const [f, setF] = useState({
    name: initial.name || '',
    role: initial.role || '',
    level: initial.level || '',
    team: initial.team || '',
    relationship: initial.relationship || '',
    notes: initial.notes || '',
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const levels = f.level && !LEVELS.includes(f.level) ? [f.level, ...LEVELS] : LEVELS;
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(f);
      }}
    >
      <Field label="Name">
        <input className="input" value={f.name} onChange={set('name')} required autoFocus />
      </Field>
      <Field label="Role">
        <input className="input" value={f.role} onChange={set('role')} placeholder="Principal Engineer, Sr. Manager…" />
      </Field>
      <Field label="Level">
        <select className="select" value={f.level} onChange={set('level')}>
          <option value="">Unknown</option>
          {levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </Field>
      <Field label="Team">
        <input className="input" value={f.team} onChange={set('team')} />
      </Field>
      <Field label="Relationship">
        <select className="select" value={f.relationship} onChange={set('relationship')}>
          <option value="">—</option>
          {RELATIONSHIPS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </Field>
      <Field label="Notes" full>
        <textarea className="textarea" value={f.notes} onChange={set('notes')} />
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
