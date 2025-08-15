import React, { useEffect, useState } from 'react';
import { listProjects, getJson, ApiError, type Project } from '../apiClient';
import { Link, useNavigate } from 'react-router-dom';
import CreateProjectModal from '../components/CreateProjectModal';

type Finding = { id: string; title: string; severity: string; projectId: string; createdAt: string };

const Card: React.FC<{ title: string; children: React.ReactNode; footer?: React.ReactNode }> = ({ title, children, footer }) => (
  <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 16 }}>
    <h3 style={{ marginTop: 0 }}>{title}</h3>
    <div>{children}</div>
    {footer && <div style={{ marginTop: 12 }}>{footer}</div>}
  </div>
);

const Dashboard: React.FC = () => {
  const nav = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [recentFindings, setRecentFindings] = useState<Finding[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Load projects + sample recent findings (from first project if exists)
  useEffect(() => {
    (async () => {
      try {
        const p = await listProjects();
        setProjects(p.slice(0, 5));
        // load recent from first project as a preview
        if (p[0]) {
          const f = await getJson<Finding[]>(`/api/findings?projectId=${p[0].id}`);
          setRecentFindings(f.slice(0, 5));
        }
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load dashboard');
      }
    })();
  }, []);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <h1 style={{ margin: 0 }}>Dashboard</h1>
      {error && <p style={{ color: 'red' }}>{error}</p>}

      {/* Quick actions */}
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <Card
          title="Create Project"
          footer={<button onClick={() => setShowCreate(true)}>Open Create Modal</button>}>
          <p>Start a new client engagement and track findings.</p>
        </Card>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <Card title="Create Project" footer={<button onClick={() => nav('/projects')}>Open Projects</button>}>
          <p>Start a new client engagement and track findings.</p>
        </Card>
        <Card title="View Findings">
          <p>Browse, triage, and export findings for reporting.</p>
          <button onClick={() => nav('/findings/last')}>Open Findings</button>
        </Card>
        <Card title="User Management">
          <p>Invite teammates, assign roles, and manage org access.</p>
          <button onClick={() => nav('/users')}>Manage Users</button>
        </Card>
        
      </div>

      {/* Recent projects */}
      <Card title="Recent Projects" footer={<Link to="/projects">View all projects →</Link>}>
        {projects.length === 0 ? (
          <p>No projects yet.</p>
        ) : (
          <ul>
            {projects.map(p => (
              <li key={p.id}>
                <Link to={`/findings/${p.id}`} style={{ textDecoration: 'none' }}>
                  <strong>{p.name}</strong>
                </Link>
                {p.clientName ? ` — ${p.clientName}` : ''}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Recent findings (from first project preview) */}
      <Card title="Recent Findings (preview)">
        {recentFindings.length === 0 ? (
          <p>No recent findings.</p>
        ) : (
          <ul>
            {recentFindings.map(f => (
              <li key={f.id}>
                <span style={{ fontWeight: 600 }}>{f.severity}</span> — {f.title}
              </li>
            ))}
          </ul>
        )}
      </Card>

        {showCreate && (
        <CreateProjectModal
          onClose={() => setShowCreate(false)}
          onCreated={(proj) => setProjects((prev) => [proj, ...prev])}
        />
      )}
        </div>
    </div>
  );
}

export default Dashboard;