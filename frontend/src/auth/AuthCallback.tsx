import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { setAccessToken } from '../apiClient';
import { useAuth } from './AuthProvider';

export default function AuthCallback() {
  const nav = useNavigate();
  const { setUser } = useAuth();

  useEffect(() => {
    (async () => {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const token = hash.get('token');
      if (token) {
        setAccessToken(token);
        const me = await fetch(import.meta.env.VITE_API_URL + '/auth/me', { headers: { Authorization: `Bearer ${token}` } });
        if (me.ok) setUser(await me.json());
        nav('/');
      } else {
        nav('/login?error=callback');
      }
    })();
  }, [nav, setUser]);

  return <div className="p-6">Signing you in…</div>;
}