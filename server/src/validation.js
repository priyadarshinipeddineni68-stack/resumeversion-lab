// Field-level validation. Each validator returns { value, errors } where errors is {} when valid.
const STATUSES = ['saved', 'applied', 'interview', 'rejected', 'offer'];

function str(body, field, errors, { required = false, max = 200 } = {}) {
  const v = body[field];
  if (v === undefined || v === null || (typeof v === 'string' && v.trim() === '')) {
    if (required) errors[field] = 'Required.';
    return '';
  }
  if (typeof v !== 'string') {
    errors[field] = 'Must be a string.';
    return '';
  }
  if (v.trim().length > max) errors[field] = `Must be at most ${max} characters.`;
  return v.trim();
}

function validateResume(body = {}) {
  const errors = {};
  const value = {
    label: str(body, 'label', errors, { required: true, max: 100 }),
    targetRole: str(body, 'targetRole', errors, { required: true, max: 100 }),
    notes: str(body, 'notes', errors, { max: 2000 }),
    skills: [],
  };
  const skills = body.skills === undefined ? [] : body.skills;
  if (!Array.isArray(skills)) {
    errors.skills = 'Must be an array of strings.';
  } else if (skills.some((s) => typeof s !== 'string' || !s.trim())) {
    errors.skills = 'Every skill must be a non-empty string.';
  } else if (skills.some((s) => s.trim().length > 50)) {
    errors.skills = 'Each skill must be at most 50 characters.';
  } else if (skills.length > 100) {
    errors.skills = 'At most 100 skills.';
  } else {
    const seen = new Set();
    for (const s of skills.map((x) => x.trim())) {
      if (!seen.has(s.toLowerCase())) {
        seen.add(s.toLowerCase());
        value.skills.push(s);
      }
    }
  }
  return { value, errors };
}

function validateApplication(body = {}) {
  const errors = {};
  const value = {
    company: str(body, 'company', errors, { required: true, max: 100 }),
    roleTitle: str(body, 'roleTitle', errors, { required: true, max: 100 }),
    jobDescription: str(body, 'jobDescription', errors, { max: 20000 }),
    resumeId: str(body, 'resumeId', errors, { required: true, max: 100 }),
    submissionDate: str(body, 'submissionDate', errors, { max: 10 }),
    status: str(body, 'status', errors, { required: true, max: 20 }),
  };
  if (value.status && !STATUSES.includes(value.status)) {
    errors.status = `Must be one of: ${STATUSES.join(', ')}.`;
  }
  if (value.submissionDate && !errors.submissionDate) {
    const d = new Date(value.submissionDate + 'T00:00:00Z');
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(value.submissionDate) &&
      !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value.submissionDate);
    if (!ok) errors.submissionDate = 'Must be a valid date (YYYY-MM-DD).';
  }
  return { value, errors };
}

module.exports = { validateResume, validateApplication, STATUSES };
