import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';

const linkStyle: React.CSSProperties = {
  display: 'block', padding: '10px 12px', borderRadius: 6, textDecoration: 'none'
};

const activeStyle: React.CSSProperties = {
  background: 'rgba(0,0,0,0.08)', fontWeight: 600
};

const Sidebar: React.FC = () => (
  <aside style={{
    width: 240, borderRight: '1px solid #e5e7eb', padding: 16,
    display: 'flex', flexDirection: 'column', gap: 8
  }}>
    <div style={{ fontWeight: 700, marginBottom: 8 }}>PTR</div>
    <NavLink to="/" end style={({ isActive }) => ({ ...linkStyle, ...(isActive ? activeStyle : {}) })}>🏠 Dashboard</NavLink>
    <NavLink to="/projects" style={({ isActive }) => ({ ...linkStyle, ...(isActive ? activeStyle : {}) })}>📁 Projects</NavLink>
    <NavLink to="/findings/last" style={({ isActive }) => ({ ...linkStyle, ...(isActive ? activeStyle : {}) })}>🧩 Findings</NavLink>
    <NavLink to="/users" style={({ isActive }) => ({ ...linkStyle, ...(isActive ? activeStyle : {}) })}>👥 User Management</NavLink>
    <div style={{ marginTop: 'auto', fontSize: 12, color: '#6b7280' }}>
      v0.1 • React + Vite
    </div>
  </aside>
);

const Topbar: React.FC = () => {
  const { user, logout } = useAuth();
  return (
    <header style={{
      height: 56, borderBottom: '1px solid #e5e7eb',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '0 16px', background: '#fff', position: 'sticky', top: 0, zIndex: 1
    }}>
      <div />
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {user?.avatarUrl && <img src={user.avatarUrl} alt="" width={28} height={28} style={{ borderRadius: '50%' }} />}
        <span style={{ fontSize: 14 }}>{user?.name || user?.email}</span>
        <button onClick={logout} style={{ padding: '6px 10px' }}>Logout</button>
      </div>
    </header>
  );
};

const AppLayout: React.FC = () => {
  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f7f7f7' }}>
      <Sidebar />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Topbar />
        <main style={{ padding: 20 }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
