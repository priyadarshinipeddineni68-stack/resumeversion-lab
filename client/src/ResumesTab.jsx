import { useEffect, useState } from 'react';
import { api } from './api.js';

const EMPTY = { label: '', targetRole: '', notes: '', skills: '' };

const parseSkills = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);

function validate(f) {
  const e = {};
  if (!f.label.trim()) e.label = 'Required.';
  else if (f.label.trim().length > 100) e.label = 'Must be at most 100 characters.';
  if (!f.targetRole.trim()) e.targetRole = 'Required.';
  else if (f.targetRole.trim().length > 100) e.targetRole = 'Must be at most 100 characters.';
  if (f.notes.length > 2000) e.notes = 'Must be at most 2000 characters.';
  const skills = parseSkills(f.skills);
  if (skills.some((s) => s.length > 50)) e.skills = 'Each skill must be at most 50 characters.';
  else if (skills.length > 100) e.skills = 'At most 100 skills.';
  return e;
}

export function Field({ label, error, children }) {
  return (
    <label className={`field ${error ? 'has-error' : ''}`}>
      <span>{label}</span>
      {children}
      {error && <small className="field-error">{error}</small>}
    </label>
  );
}

function ResumeForm({ initial, onSaved, onCancel }) {
  const [form, setForm] = useState(initial
    ? { ...initial, skills: initial.skills.join(', ') }
    : EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const v = validate(form);
    setErrors(v);
    setFormError('');
    if (Object.keys(v).length) return;
    setSaving(true);
    const body = { label: form.label, targetRole: form.targetRole, notes: form.notes, skills: parseSkills(form.skills) };
    try {
      if (initial) await api.updateResume(initial.id, body);
      else await api.createResume(body);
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
      <h2>{initial ? 'Edit resume version' : 'New resume version'}</h2>
      <div className="grid-2">
        <Field label="Label *" error={errors.label}>
          <input value={form.label} onChange={set('label')} placeholder="Backend v2" />
        </Field>
        <Field label="Target role *" error={errors.targetRole}>
          <input value={form.targetRole} onChange={set('targetRole')} placeholder="Backend Engineer" />
        </Field>
      </div>
      <Field label="Skills documented on this resume (comma-separated)" error={errors.skills}>
        <input value={form.skills} onChange={set('skills')} placeholder="Node.js, PostgreSQL, Docker" />
      </Field>
      <Field label="Notes" error={errors.notes}>
        <textarea rows={3} value={form.notes} onChange={set('notes')} />
      </Field>
      {formError && <p className="error-text">{formError}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function SentTo({ resumeId, refreshKey }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let live = true;
    setState({ loading: true });
    api.resumeApplications(resumeId)
      .then((apps) => live && setState({ apps }))
      .catch((e) => live && setState({ error: e.message }));
    return () => { live = false; };
  }, [resumeId, refreshKey]);
  if (state.loading) return <p className="muted small">Loading roles…</p>;
  if (state.error) return <p className="error-text small">{state.error}</p>;
  if (!state.apps.length) return <p className="muted small">Not sent to any role yet.</p>;
  return (
    <ul className="sent-to">
      {state.apps.map((a) => (
        <li key={a.id}>{a.roleTitle} at {a.company} <span className={`badge ${a.status}`}>{a.status}</span></li>
      ))}
    </ul>
  );
}

export default function ResumesTab({ resumes, applications, onChange }) {
  const [editing, setEditing] = useState(null); // null | 'new' | resume
  const [cardError, setCardError] = useState({});

  async function remove(r) {
    if (!window.confirm(`Delete "${r.label}"?`)) return;
    setCardError({});
    try {
      await api.deleteResume(r.id);
      onChange();
    } catch (e) {
      setCardError({ [r.id]: e.message });
    }
  }

  return (
    <section>
      {editing ? (
        <ResumeForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={() => { setEditing(null); onChange(); }}
        />
      ) : (
        <button className="primary" onClick={() => setEditing('new')}>+ New resume version</button>
      )}

      {!resumes.length && <p className="muted">No resume versions yet. Add one to get started.</p>}
      <div className="cards">
        {resumes.map((r) => (
          <article key={r.id} className="card">
            <div className="card-head">
              <div>
                <h3>{r.label}</h3>
                <p className="muted">{r.targetRole}</p>
              </div>
              <div className="actions">
                <button onClick={() => setEditing(r)}>Edit</button>
                <button className="danger" onClick={() => remove(r)}>Delete</button>
              </div>
            </div>
            {cardError[r.id] && <p className="error-text">{cardError[r.id]}</p>}
            <div className="chips">
              {r.skills.length ? r.skills.map((s) => <span key={s} className="chip">{s}</span>)
                : <span className="muted small">No skills listed.</span>}
            </div>
            {r.notes && <p className="notes">{r.notes}</p>}
            <h4>Sent to</h4>
            <SentTo resumeId={r.id} refreshKey={JSON.stringify(applications.map((a) => [a.id, a.resumeId, a.status]))} />
          </article>
        ))}
      </div>
    </section>
  );
}
