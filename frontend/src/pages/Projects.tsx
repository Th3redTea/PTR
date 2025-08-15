import React, { useEffect, useState } from 'react';
import { listProjects, ApiError, type Project } from '../apiClient';
import CreateProjectModal from '../components/CreateProjectModal';

const Projects: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setProjects(await listProjects());
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Unexpected error');
      }
    })();
  }, []);

  return (
    <div style={{ padding: 24 }}>
      <h1>Projects</h1>
      <button onClick={() => setShowCreate(true)}>+ New Project</button>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <ul>
        {projects.map((p) => (
          <li key={p.id}><strong>{p.name}</strong> — {p.clientName || 'No client'}</li>
        ))}
      </ul>

      {showCreate && (
        <CreateProjectModal
          onClose={() => setShowCreate(false)}
          onCreated={(proj) => setProjects((prev) => [proj, ...prev])}
        />
      )}
    </div>
  );
};


export default Projects;
