// ======================
// ProtectedRoute.tsx
// Purpose: Guard pages so only authenticated users can see them.
// If auth state is still loading, show a lightweight placeholder.
// If the user is not logged in, redirect to /login.
// Usage (React Router v6):
//   <Route path="/projects" element={<ProtectedRoute><Projects /></ProtectedRoute>} />
// ======================

import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';

type Props = {
  children: JSX.Element; // The page component you want to protect
};

export const ProtectedRoute: React.FC<Props> = ({ children }) => {
  // Pull auth state from our provider
  const { user, loading } = useAuth();

  // Keep track of where the user tried to go (nice-to-have for redirects)
  const location = useLocation();

  // 1) While we’re checking session (silent refresh), render a lightweight UI
  if (loading) {
    return (
      <div style={{ padding: 24 }}>
        Checking your session…
      </div>
    );
  }

  // 2) If no user after loading finished → redirect to /login
  //    We also pass `state.from` so you can optionally return the user
  //    to the original page after login.
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // 3) Authenticated → render the protected page
  return children;
};

export default ProtectedRoute;
