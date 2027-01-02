'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { authClient } from '@/lib/betterAuthClient';
import { clearOfflinePass } from '@/lib/offlinePassCache';

export interface StudentUser {
  googleId: string;
  email: string;
  name: string;
  avatar?: string;
  token?: string;
}

export interface StudentTicket {
  teamId: string;
  token: string;
  teamName?: string;
}

interface StudentAuthContextType {
  user: StudentUser | null;
  ticket: StudentTicket | null;
  hasRegistration: boolean;
  checkingRegistration: boolean;
  loading: boolean;
  authExpired: boolean;
  login: (userData: StudentUser) => Promise<StudentTicket | null>;
  logout: () => Promise<void>;
  refreshTicket: () => Promise<StudentTicket | null>;
  markAuthExpired: () => void;
  clearAuthExpired: () => void;
}

const STORAGE_KEY = 'student_auth_session';
const TICKET_STORAGE_KEY = 'student_ticket_session';

const StudentAuthContext = createContext<StudentAuthContextType | undefined>(undefined);

export function StudentAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<StudentUser | null>(null);
  const [ticket, setTicket] = useState<StudentTicket | null>(null);
  const [hasRegistration, setHasRegistration] = useState(false);
  const [checkingRegistration, setCheckingRegistration] = useState(false);
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [authExpired, setAuthExpired] = useState(false);
  const { data: betterSession, isPending: betterAuthPending } = authClient.useSession();

  const verifyCachedTicket = useCallback(
    async (cached: StudentTicket | null): Promise<StudentTicket | null> => {
      if (!cached?.teamId || !cached?.token) return null;
      try {
        const res = await fetch(
          `/api/public/team-lookup?teamId=${encodeURIComponent(cached.teamId)}&token=${encodeURIComponent(cached.token)}`,
          { credentials: 'include' }
        );
        if (res.ok) {
          const data = await res.json();
          const refreshed: StudentTicket = {
            teamId: data.team?.teamId || cached.teamId,
            token: cached.token,
            teamName: data.team?.teamName || cached.teamName,
          };
          setTicket(refreshed);
          setHasRegistration(true);
          localStorage.setItem(TICKET_STORAGE_KEY, JSON.stringify(refreshed));
          return refreshed;
        }
        if (res.status === 404) {
          setTicket(null);
          setHasRegistration(false);
          localStorage.removeItem(TICKET_STORAGE_KEY);
          return null;
        }
      } catch {
        // Keep cached ticket on transient network failures
      }
      return cached;
    },
    []
  );

  const checkTicketForUser = useCallback(
    async (u: StudentUser | null, cachedTicket: StudentTicket | null = null): Promise<StudentTicket | null> => {
      setCheckingRegistration(true);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (u?.token) {
          headers.Authorization = `Bearer ${u.token}`;
        }
        const res = await fetch('/api/public/find-registration', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(u?.token ? { googleToken: u.token } : {}),
        });

        if (res.ok) {
          setAuthExpired(false);
          const data = await res.json();
          if (data.teamId) {
            setHasRegistration(true);
            if (data.token) {
              const t: StudentTicket = {
                teamId: data.teamId,
                token: data.token,
                teamName: data.teamName,
              };
              setTicket(t);
              localStorage.setItem(TICKET_STORAGE_KEY, JSON.stringify(t));
              return t;
            }
            // Pending or rejected paid registration: team exists, QR token not unlocked yet
            setTicket(null);
            localStorage.removeItem(TICKET_STORAGE_KEY);
            return null;
          }
        } else if (res.status === 404) {
          setAuthExpired(false);
          setHasRegistration(false);
          setTicket(null);
          localStorage.removeItem(TICKET_STORAGE_KEY);
          return null;
        } else if (res.status === 401) {
          // Session cookie or Google ID token (>1h) expired: expose hint and verify cached ticket via permanent teamId + checkinToken
          if (u) {
            setAuthExpired(true);
          }
          return await verifyCachedTicket(cachedTicket);
        }
      } catch (err) {
        console.warn('Failed to sync student ticket:', err);
      } finally {
        setCheckingRegistration(false);
      }
      return cachedTicket;
    },
    [verifyCachedTicket]
  );

  // Initialize session from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const storedTicket = localStorage.getItem(TICKET_STORAGE_KEY);

      let parsedTicket: StudentTicket | null = null;
      if (storedTicket) {
        try {
          parsedTicket = JSON.parse(storedTicket);
          setTicket(parsedTicket);
        } catch {}
      }

      if (stored) {
        const parsed = JSON.parse(stored) as StudentUser;
        setUser(parsed);
        // Refresh ticket in background without wiping on expired Google token
        checkTicketForUser(parsed, parsedTicket);
      } else if (parsedTicket) {
        verifyCachedTicket(parsedTicket);
      }
    } catch (err) {
      console.error('Failed to load student auth session:', err);
    } finally {
      setStorageLoaded(true);
    }
  }, [checkTicketForUser, verifyCachedTicket]);

  // Sync Better Auth HTTP-only session if active
  useEffect(() => {
    if (betterSession?.user?.email) {
      const baUser: StudentUser = {
        googleId: betterSession.user.id,
        email: betterSession.user.email,
        name: betterSession.user.name || 'Student',
        avatar: betterSession.user.image || undefined,
      };
      setAuthExpired(false);
      setUser(baUser);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(baUser));
      let cached: StudentTicket | null = null;
      try {
        const rawTicket = localStorage.getItem(TICKET_STORAGE_KEY);
        if (rawTicket) cached = JSON.parse(rawTicket);
      } catch {}
      checkTicketForUser(baUser, cached);
    }
  }, [betterSession, checkTicketForUser]);

  const login = useCallback(
    async (userData: StudentUser): Promise<StudentTicket | null> => {
      setAuthExpired(false);
      setUser(userData);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
      const t = await checkTicketForUser(userData);
      return t;
    },
    [checkTicketForUser]
  );

  const logout = useCallback(async () => {
    setAuthExpired(false);
    setUser(null);
    setTicket(null);
    setHasRegistration(false);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(TICKET_STORAGE_KEY);
    clearOfflinePass();
    try {
      await authClient.signOut();
    } catch {
      // Ignore network errors during sign-out cleanup
    }
  }, []);

  const refreshTicket = useCallback(async (): Promise<StudentTicket | null> => {
    if (!user && !betterSession?.user) return null;
    return await checkTicketForUser(user, ticket);
  }, [user, betterSession?.user, ticket, checkTicketForUser]);

  const markAuthExpired = useCallback(() => {
    setAuthExpired(true);
  }, []);

  const clearAuthExpired = useCallback(() => {
    setAuthExpired(false);
  }, []);

  const loading = !storageLoaded || (betterAuthPending && !user);

  const value = useMemo<StudentAuthContextType>(
    () => ({
      user,
      ticket,
      hasRegistration,
      checkingRegistration,
      loading,
      authExpired,
      login,
      logout,
      refreshTicket,
      markAuthExpired,
      clearAuthExpired,
    }),
    [
      user,
      ticket,
      hasRegistration,
      checkingRegistration,
      loading,
      authExpired,
      login,
      logout,
      refreshTicket,
      markAuthExpired,
      clearAuthExpired,
    ]
  );

  return (
    <StudentAuthContext.Provider value={value}>
      {children}
    </StudentAuthContext.Provider>
  );
}

export function useStudentAuth() {
  const context = useContext(StudentAuthContext);
  if (!context) {
    throw new Error('useStudentAuth must be used within a StudentAuthProvider');
  }
  return context;
}
