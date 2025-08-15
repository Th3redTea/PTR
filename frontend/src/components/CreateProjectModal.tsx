import React, { useEffect, useState } from 'react';
import {
  createProject,
  listOrganizations,
  type Project,
  type Organization,
  ApiError,
} from '../apiClient';

type Props = {
  onClose: () => void;
  onCreated: (project: Project) => void;
};

const overlay: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50
};
const modal: React.CSSProperties = {
  background: '#fff', padding: 20, borderRadius: 8, width: '100%', maxWidth: 460
};

export default function CreateProjectModal({ onClose, onCreated }: Props) {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [orgId, setOrgId] = useState<string>('');
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load orgs on open
  useEffect(() => {
    (async () => {
      try {
        const data = await listOrganizations();
        setOrgs(data);
        if (data[0]) setOrgId(data[0].id);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Failed to load organizations');
      }
    })();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId) { setError('Please select an organization'); return; }
    setLoading(true);
    setError(null);
    try {
      const proj = await createProject({ orgId, name, clientName });
      onCreated(proj);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create project');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={overlay} onClick={onClose}>
      <div style={modal} onClick={e => e.stopPropagation()}>
        <h2 style={{ marginTop: 0 }}>Create Project</h2>
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
          <div>
            <label>Organization</label><br />
            <select
              value={orgId}
              onChange={e => setOrgId(e.target.value)}
              style={{ width: '100%' }}
            >
              {orgs.map(o => (
                <option key={o.id} value={o.id}>
                  {o.name} {o.role ? `(${o.role})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label>Project Name</label><br />
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              required
              style={{ width: '100%' }}
              placeholder="e.g., Q3 External Pentest"
            />
          </div>

          <div>
            <label>Client Name (optional)</label><br />
            <input
              value={clientName}
              onChange={e => setClientName(e.target.value)}
              style={{ width: '100%' }}
              placeholder="e.g., Acme Corp"
            />
          </div>

          {error && <p style={{ color: 'red' }}>{error}</p>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" disabled={loading}>
              {loading ? 'Creating…' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
