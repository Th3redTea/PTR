// ======================
// AuthProvider.tsx
// Purpose: Holds global auth state for the React app.
// - Attempts a silent refresh on boot to restore a session
// - Exposes user info, loading flag, login URL builder, and logout()
// - Stores short-lived access token in memory (via setAccessToken)
// ======================

import React, { createContext, useContext, useEffect, useState } from 'react';
import { setAccessToken, getJson } from '../apiClient'; // Our tiny HTTP client

// -------- Types for the user object returned by /auth/me --------
export type User = {
  id: string;
  email: string;
  name?: string | null;
  avatarUrl?: string | null;
};

// -------- Shape of what we expose via React Context to the app --------
type AuthContextShape = {
  user: User | null;                                  // Currently logged-in user (or null)
  loading: boolean;                                   // True while we’re checking/refreshing session
  loginUrl: (provider?: 'google') => string;          // Build the correct OAuth start URL
  logout: () => Promise<void>;                        // Clears session (server + client)
  setUser: React.Dispatch<React.SetStateAction<User | null>>; // Rarely needed; exposed for flexibility
};

// Create an actual Context with a placeholder (we’ll set the real value in the Provider)
const AuthCtx = createContext<AuthContextShape>({} as AuthContextShape);

// Small helper so we don’t repeat this everywhere
const API_BASE = import.meta.env.VITE_API_URL as string;

/**
 * AuthProvider — wraps your entire app (see App.tsx)
 * Responsibilities:
 * 1) On mount, try refreshing tokens using the HttpOnly cookie (/auth/refresh)
 * 2) If refresh succeeds, set access token in memory and fetch /auth/me
 * 3) Provide loginUrl() and logout() helpers to UI
 */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // user: null when logged out; User object when logged in
  const [user, setUser] = useState<User | null>(null);

  // loading: true until we finish the initial refresh attempt
  const [loading, setLoading] = useState<boolean>(true);

  // ---------- Boot-time silent refresh ----------
  useEffect(() => {
    let cancelled = false; // guard against state updates after unmount

    (async () => {
      try {
        // Ask backend to rotate refresh token (cookie) and return a fresh access token
        const r = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          credentials: 'include', // IMPORTANT: send cookies
        });

        // If refresh worked, backend returns { accessToken }
        if (r.ok) {
          const { accessToken } = (await r.json()) as { accessToken?: string };
          if (accessToken) {
            // Put short-lived token into memory (NOT localStorage)
            setAccessToken(accessToken);

            // Now we can call /auth/me (Authorization header will be attached by apiClient)
            const me = await getJson<User>('/auth/me');

            if (!cancelled) setUser(me);
          }
        }
      } catch {
        // Swallow errors: a failed refresh just means “not logged in”
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // ---------- Where to send the user to start OAuth ----------
  const loginUrl = (provider: 'google' = 'google') =>
    `${API_BASE}/auth/${provider}`;

  // ---------- Logout flow ----------
  const logout = async () => {
    try {
      // Tell backend to invalidate refresh token(s) and clear cookie
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      // Clear the in-memory access token and user state
      setAccessToken(null);
      setUser(null);
    }
  };

  // Provide the auth state + helpers to all children
  const value: AuthContextShape = { user, loading, loginUrl, logout, setUser };

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
};

// -------- Convenience hook so components can read auth state easily --------
export const useAuth = () => useContext(AuthCtx);
