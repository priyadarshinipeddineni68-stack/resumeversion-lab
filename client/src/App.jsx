import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import ResumesTab from './ResumesTab.jsx';
import ApplicationsTab from './ApplicationsTab.jsx';

export default function App() {
  const [tab, setTab] = useState('resumes');
  const [resumes, setResumes] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setError('');
    try {
      const [r, a] = await Promise.all([api.listResumes(), api.listApplications()]);
      setResumes(r);
      setApplications(a);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  return (
    <div className="app">
      <header>
        <h1>ResumeVersion Lab</h1>
        <nav className="tabs" role="tablist">
          {['resumes', 'applications'].map((t) => (
            <button key={t} role="tab" aria-selected={tab === t}
              className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
              {t === 'resumes' ? `Resumes (${resumes.length})` : `Applications (${applications.length})`}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {loading ? <p className="muted">Loading…</p>
          : error ? (
            <div className="error-box">
              <p>{error}</p>
              <button onClick={() => { setLoading(true); reload(); }}>Retry</button>
            </div>
          )
          : tab === 'resumes'
            ? <ResumesTab resumes={resumes} applications={applications} onChange={reload} />
            : <ApplicationsTab resumes={resumes} applications={applications} onChange={reload} />}
      </main>
    </div>
  );
}
