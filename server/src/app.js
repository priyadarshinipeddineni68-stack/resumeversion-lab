const express = require('express');
const repo = require('./repository');
const { validateResume, validateApplication } = require('./validation');
const { compareSkills } = require('./skills/matcher');

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const notFound = (what) => new HttpError(404, `${what} not found.`);
const invalid = (errors) => new HttpError(400, 'Validation failed.', { errors });
// Forward async errors to the central error handler.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const app = express();
app.use(express.json({ limit: '200kb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));

// ---- Resumes ----
app.get('/api/resumes', wrap(async (req, res) => res.json(await repo.resumes.list())));

app.get('/api/resumes/:id', wrap(async (req, res) => {
  const resume = await repo.resumes.get(req.params.id);
  if (!resume) throw notFound('Resume');
  res.json(resume);
}));

app.get('/api/resumes/:id/applications', wrap(async (req, res) => {
  if (!(await repo.resumes.get(req.params.id))) throw notFound('Resume');
  res.json(await repo.applications.find((a) => a.resumeId === req.params.id));
}));

app.post('/api/resumes', wrap(async (req, res) => {
  const { value, errors } = validateResume(req.body);
  if (Object.keys(errors).length) throw invalid(errors);
  res.status(201).json(await repo.resumes.create(value));
}));

app.put('/api/resumes/:id', wrap(async (req, res) => {
  const { value, errors } = validateResume(req.body);
  if (Object.keys(errors).length) throw invalid(errors);
  const updated = await repo.resumes.update(req.params.id, value);
  if (!updated) throw notFound('Resume');
  res.json(updated);
}));

app.delete('/api/resumes/:id', wrap(async (req, res) => {
  if (!(await repo.resumes.get(req.params.id))) throw notFound('Resume');
  const linked = await repo.applications.find((a) => a.resumeId === req.params.id);
  if (linked.length) {
    throw new HttpError(409,
      `This resume is linked to ${linked.length} application(s). Reassign or delete those applications first.`,
      { linkedApplications: linked.length });
  }
  await repo.resumes.remove(req.params.id);
  res.status(204).end();
}));

// ---- Applications ----
async function validateApplicationWithResume(body) {
  const { value, errors } = validateApplication(body);
  if (!errors.resumeId && !(await repo.resumes.get(value.resumeId))) {
    errors.resumeId = 'Resume version does not exist.';
  }
  if (Object.keys(errors).length) throw invalid(errors);
  return value;
}

app.get('/api/applications', wrap(async (req, res) => {
  const { status } = req.query;
  const all = await repo.applications.list();
  res.json(status ? all.filter((a) => a.status === status) : all);
}));

app.get('/api/applications/:id', wrap(async (req, res) => {
  const application = await repo.applications.get(req.params.id);
  if (!application) throw notFound('Application');
  res.json(application);
}));

app.get('/api/applications/:id/comparison', wrap(async (req, res) => {
  const application = await repo.applications.get(req.params.id);
  if (!application) throw notFound('Application');
  const resume = await repo.resumes.get(application.resumeId);
  if (!resume) throw notFound('Linked resume');
  res.json({
    applicationId: application.id,
    resumeId: resume.id,
    resumeLabel: resume.label,
    ...compareSkills(application.jobDescription, resume.skills),
  });
}));

app.post('/api/applications', wrap(async (req, res) => {
  const value = await validateApplicationWithResume(req.body);
  res.status(201).json(await repo.applications.create(value));
}));

app.put('/api/applications/:id', wrap(async (req, res) => {
  if (!(await repo.applications.get(req.params.id))) throw notFound('Application');
  const value = await validateApplicationWithResume(req.body);
  res.json(await repo.applications.update(req.params.id, value));
}));

app.delete('/api/applications/:id', wrap(async (req, res) => {
  if (!(await repo.applications.remove(req.params.id))) throw notFound('Application');
  res.status(204).end();
}));

// ---- 404 + central error handler ----
// Only /api/* 404s here; non-API paths fall through to the static client (index.js).
app.use('/api', (req, res, next) => next(new HttpError(404, `Route ${req.method} ${req.originalUrl} not found.`)));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...err.extra });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});

module.exports = app;
