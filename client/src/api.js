// Thin fetch wrapper. Throws an Error carrying .status and .errors (field-level) on failure.
async function request(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('Cannot reach the server. Is it running?'), { status: 0 });
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.errors = data?.errors || {};
    throw err;
  }
  return data;
}

export const api = {
  listResumes: () => request('GET', '/api/resumes'),
  resumeApplications: (id) => request('GET', `/api/resumes/${id}/applications`),
  createResume: (body) => request('POST', '/api/resumes', body),
  updateResume: (id, body) => request('PUT', `/api/resumes/${id}`, body),
  deleteResume: (id) => request('DELETE', `/api/resumes/${id}`),
  listApplications: () => request('GET', '/api/applications'),
  createApplication: (body) => request('POST', '/api/applications', body),
  updateApplication: (id, body) => request('PUT', `/api/applications/${id}`, body),
  deleteApplication: (id) => request('DELETE', `/api/applications/${id}`),
  comparison: (id) => request('GET', `/api/applications/${id}/comparison`),
};

export const STATUSES = ['saved', 'applied', 'interview', 'rejected', 'offer'];
