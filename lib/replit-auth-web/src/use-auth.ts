import { useCallback, useEffect, useState } from 'react';
import type { AuthUser } from '@workspace/api-client-react';

export type { AuthUser };

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: () => void;
  logout: () => void;
}

function getReturnPath() {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';
  const { pathname, search, hash, origin } = window.location;
  const path = `${pathname}${search}${hash}`;
  // Keep the current page within this artifact; the server validates returnTo
  // again before storing it and before redirecting after login or logout.
  if (
    !path.startsWith('/') ||
    path.startsWith('//') ||
    /[\\\r\n]/.test(path) ||
    (base !== '/' && pathname !== base && !pathname.startsWith(`${base}/`))
  ) {
    return base;
  }
  try {
    return new URL(path, origin).origin === origin ? path : base;
  } catch {
    return base;
  }
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/auth/user', { credentials: 'include' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ user: AuthUser | null }>;
      })
      .then((data) => {
        if (!cancelled) {
          setUser(data.user ?? null);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null);
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(() => {
    window.location.href = `/api/login?returnTo=${encodeURIComponent(getReturnPath())}`;
  }, []);

  const logout = useCallback(() => {
    window.location.href = `/api/logout?returnTo=${encodeURIComponent(getReturnPath())}`;
  }, []);

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    login,
    logout,
  };
}
