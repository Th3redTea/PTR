import React from 'react';

export default function Login() {
  // Get the API base URL from .env (Vite)
  const API_BASE = import.meta.env.VITE_API_URL as string;

  function handleGoogleLogin() {
    // Redirect user to backend's Google OAuth start endpoint
    window.location.href = `${API_BASE}/auth/google`;
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        background: '#f5f5f5',
        fontFamily: 'sans-serif',
      }}
    >
      <div
        style={{
          background: '#fff',
          padding: '2rem',
          borderRadius: '8px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          width: '100%',
          maxWidth: '400px',
          textAlign: 'center',
        }}
      >
        <h1 style={{ marginBottom: '1rem' }}>Pentest Reporting</h1>
        <p style={{ marginBottom: '2rem' }}>
          Sign in to access your dashboard and manage reports.
        </p>

        <button
          onClick={handleGoogleLogin}
          style={{
            background: '#4285F4',
            color: '#fff',
            border: 'none',
            padding: '0.75rem 1.5rem',
            borderRadius: '4px',
            fontSize: '1rem',
            cursor: 'pointer',
          }}
        >
          Sign in with Google
        </button>
      </div>
    </div>
  );
}
