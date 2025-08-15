import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { getJson, ApiError, listProjects, type Project } from '../apiClient';

type Finding = { id: string; title: string; severity: string; createdAt: string };

const Findings: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const nav = useNavigate();
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [error, setError] = useState<string | null>(null);

  // load project list and pick target project
  useEffect(() => {
    (async () => {
      try {
        const p = await listProjects();
        setProjects(p);
        if (projectId === 'last' && p[0]) {
          setActiveProject(p[0]);
        } else {
          setActiveProject(p.find(x => x.id === projectId) || null);
        }
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load projects');
      }
    })();
  }, [projectId]);

  // load findings for active project
  useEffect(() => {
    if (!activeProject) return;
    (async () => {
      try {
        const items = await getJson<Finding[]>(`/api/findings?projectId=${activeProject.id}`);
        setFindings(items);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load findings');
      }
    })();
  }, [activeProject]);

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <h1>Findings</h1>

      {/* Project selector */}
      <div>
        <label>Select project: </label>
        <select
          value={activeProject?.id || ''}
          onChange={(e) => nav(`/findings/${e.target.value}`)}
        >
          <option value="" disabled>Select…</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {' '}<Link to="/projects">manage projects</Link>
      </div>

      {error && <p style={{ color: 'red' }}>{error}</p>}
      {!error && activeProject && findings.length === 0 && <p>No findings yet for <strong>{activeProject.name}</strong>.</p>}

      <ul>
        {findings.map(f => (
          <li key={f.id}>
            <strong>{f.severity}</strong> — {f.title}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default Findings;
