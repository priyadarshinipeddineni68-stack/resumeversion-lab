import { useEffect, useState } from 'react';
import { api, STATUSES } from './api.js';
import { Field } from './ResumesTab.jsx';

const today = () => new Date().toISOString().slice(0, 10);

function validate(f) {
  const e = {};
  if (!f.company.trim()) e.company = 'Required.';
  else if (f.company.trim().length > 100) e.company = 'Must be at most 100 characters.';
  if (!f.roleTitle.trim()) e.roleTitle = 'Required.';
  else if (f.roleTitle.trim().length > 100) e.roleTitle = 'Must be at most 100 characters.';
  if (!f.resumeId) e.resumeId = 'Pick a resume version.';
  if (!STATUSES.includes(f.status)) e.status = 'Pick a status.';
  if (f.submissionDate) {
    const d = new Date(`${f.submissionDate}T00:00:00Z`);
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(f.submissionDate) &&
      !Number.isNaN(d.getTime()) && d.toISOString().startsWith(f.submissionDate);
    if (!ok) e.submissionDate = 'Must be a valid date (YYYY-MM-DD).';
  }
  if (f.jobDescription.length > 20000) e.jobDescription = 'Must be at most 20000 characters.';
  return e;
}

function ApplicationForm({ initial, resumes, onSaved, onCancel }) {
  const [form, setForm] = useState(initial || {
    company: '', roleTitle: '', jobDescription: '', resumeId: resumes[0]?.id || '',
    submissionDate: today(), status: 'applied',
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const v = validate(form);
    // A half-typed or impossible date (e.g. 30 Feb) leaves the native input's value empty;
    // only its validity flag tells us, so don't let it silently save as "no date".
    if (e.target.elements.submissionDate?.validity.badInput) {
      v.submissionDate = 'Enter a complete, valid date or clear the field.';
    }
    setErrors(v);
    setFormError('');
    if (Object.keys(v).length) return;
    setSaving(true);
    const { company, roleTitle, jobDescription, resumeId, submissionDate, status } = form;
    const body = { company, roleTitle, jobDescription, resumeId, submissionDate, status };
    try {
      if (initial) await api.updateApplication(initial.id, body);
      else await api.createApplication(body);
      onSaved();
    } catch (err) {
      setErrors(err.errors || {});
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit} noValidate>
      <h2>{initial ? 'Edit application' : 'New application'}</h2>
      <div className="grid-2">
        <Field label="Company *" error={errors.company}>
          <input value={form.company} onChange={set('company')} />
        </Field>
        <Field label="Role title *" error={errors.roleTitle}>
          <input value={form.roleTitle} onChange={set('roleTitle')} />
        </Field>
        <Field label="Resume version *" error={errors.resumeId}>
          <select value={form.resumeId} onChange={set('resumeId')}>
            <option value="">— choose —</option>
            {resumes.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </Field>
        <Field label="Submission date" error={errors.submissionDate}>
          <input type="date" name="submissionDate" value={form.submissionDate} onChange={set('submissionDate')} />
        </Field>
        <Field label="Status *" error={errors.status}>
          <select value={form.status} onChange={set('status')}>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Job description (paste the text)" error={errors.jobDescription}>
        <textarea rows={8} value={form.jobDescription} onChange={set('jobDescription')} />
      </Field>
      {formError && <p className="error-text">{formError}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function SkillList({ title, items, kind }) {
  return (
    <div className={`skill-list ${kind}`}>
      <h4>{title} <span className="count">{items.length}</span></h4>
      {items.length
        ? <div className="chips">{items.map((s) => <span key={s} className={`chip ${kind}`}>{s}</span>)}</div>
        : <p className="muted small">None.</p>}
    </div>
  );
}

function ComparisonView({ application, onClose }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let live = true;
    setState({ loading: true });
    api.comparison(application.id)
      .then((data) => live && setState({ data }))
      .catch((e) => live && setState({ error: e.message }));
    return () => { live = false; };
  }, [application.id, application.updatedAt]);

  const d = state.data;
  return (
    <section className="card comparison" aria-live="polite">
      <div className="card-head">
        <div>
          <h2>{application.roleTitle} at {application.company}</h2>
          {d && <p className="muted">Compared with resume “{d.resumeLabel}”</p>}
        </div>
        <button onClick={onClose}>Close</button>
      </div>
      <p className="disclaimer">Keyword overlap only. This does not predict hiring outcomes.</p>
      {state.loading && <p className="muted">Loading comparison…</p>}
      {state.error && <p className="error-text">{state.error}</p>}
      {d && (
        <>
          <p className="coverage">
            Keyword coverage: <strong>{d.coverage.matched} / {d.coverage.detected}</strong> skills
            detected in the job description are documented on this resume.
          </p>
          {d.coverage.detected === 0 && (
            <p className="muted small">No dictionary skills were found in the job description.</p>
          )}
          <div className="skill-grid">
            <SkillList title="Matched" kind="matched" items={d.matched} />
            <SkillList title="Missing from resume" kind="missing" items={d.missing} />
            <SkillList title="On resume, not asked for" kind="extra" items={d.notRequested} />
          </div>
        </>
      )}
    </section>
  );
}

export default function ApplicationsTab({ resumes, applications, onChange }) {
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [rowError, setRowError] = useState('');

  const resumeLabel = (id) => resumes.find((r) => r.id === id)?.label || '(missing)';
  const shown = applications
    .filter((a) => filter === 'all' || a.status === filter)
    .sort((a, b) => (b.submissionDate || '').localeCompare(a.submissionDate || ''));
  const selected = applications.find((a) => a.id === selectedId);

  async function remove(a) {
    if (!window.confirm(`Delete application to ${a.company}?`)) return;
    setRowError('');
    try {
      await api.deleteApplication(a.id);
      if (selectedId === a.id) setSelectedId(null);
      onChange();
    } catch (e) {
      setRowError(e.message);
    }
  }

  return (
    <section>
      {editing ? (
        <ApplicationForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? null : editing}
          resumes={resumes}
          onCancel={() => setEditing(null)}
          onSaved={() => { setEditing(null); onChange(); }}
        />
      ) : (
        <div className="toolbar">
          <button className="primary" disabled={!resumes.length} onClick={() => setEditing('new')}>
            + New application
          </button>
          <label className="filter">
            Status
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>
      )}
      {!resumes.length && <p className="muted">Create a resume version first, then log applications against it.</p>}
      {rowError && <p className="error-text">{rowError}</p>}

      {selected && <ComparisonView application={selected} onClose={() => setSelectedId(null)} />}

      {shown.length ? (
        <table className="apps">
          <thead>
            <tr><th>Company</th><th>Role</th><th>Resume version</th><th>Date</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {shown.map((a) => (
              <tr key={a.id} tabIndex={0} className={a.id === selectedId ? 'selected' : ''}
                onClick={() => setSelectedId(a.id)}
                onKeyDown={(e) => e.key === 'Enter' && setSelectedId(a.id)}>
                <td data-label="Company">{a.company}</td>
                <td data-label="Role">{a.roleTitle}</td>
                <td data-label="Resume">{resumeLabel(a.resumeId)}</td>
                <td data-label="Date">{a.submissionDate || '—'}</td>
                <td data-label="Status"><span className={`badge ${a.status}`}>{a.status}</span></td>
                <td className="row-actions" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => setEditing(a)}>Edit</button>
                  <button className="danger" onClick={() => remove(a)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">{applications.length ? 'No applications with this status.' : 'No applications yet.'}</p>
      )}
    </section>
  );
}
