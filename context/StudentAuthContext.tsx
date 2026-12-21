'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authClient } from '@/lib/betterAuthClient';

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
  loading: boolean;
  login: (userData: StudentUser) => Promise<StudentTicket | null>;
  logout: () => void;
  refreshTicket: () => Promise<StudentTicket | null>;
}

const STORAGE_KEY = 'student_auth_session';
const TICKET_STORAGE_KEY = 'student_ticket_session';

const StudentAuthContext = createContext<StudentAuthContextType | undefined>(undefined);

export function StudentAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<StudentUser | null>(null);
  const [ticket, setTicket] = useState<StudentTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const { data: betterSession } = authClient.useSession();

  const verifyCachedTicket = useCallback(
    async (cached: StudentTicket | null): Promise<StudentTicket | null> => {
      if (!cached?.teamId || !cached?.token) return null;
      try {
        const res = await fetch(
          `/api/public/team-lookup?teamId=${encodeURIComponent(cached.teamId)}&token=${encodeURIComponent(cached.token)}`
        );
        if (res.ok) {
          const data = await res.json();
          const refreshed: StudentTicket = {
            teamId: data.team?.teamId || cached.teamId,
            token: cached.token,
            teamName: data.team?.teamName || cached.teamName,
          };
          setTicket(refreshed);
          localStorage.setItem(TICKET_STORAGE_KEY, JSON.stringify(refreshed));
          return refreshed;
        }
        if (res.status === 404) {
          setTicket(null);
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
      try {
        const res = await fetch('/api/public/find-registration', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(u?.token ? { googleToken: u.token } : {}),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.teamId && data.token) {
            const t: StudentTicket = {
              teamId: data.teamId,
              token: data.token,
              teamName: data.teamName,
            };
            setTicket(t);
            localStorage.setItem(TICKET_STORAGE_KEY, JSON.stringify(t));
            return t;
          }
        } else if (res.status === 404) {
          setTicket(null);
          localStorage.removeItem(TICKET_STORAGE_KEY);
          return null;
        } else if (res.status === 401) {
          // Google ID token expired (>1h): verify cached ticket via permanent teamId + checkinToken instead of wiping it
          return await verifyCachedTicket(cachedTicket);
        }
      } catch (err) {
        console.warn('Failed to sync student ticket:', err);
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
        const parsed = JSON.parse(stored);
        setUser(parsed);
        // Refresh ticket in background without wiping on expired Google token
        checkTicketForUser(parsed, parsedTicket);
      } else if (parsedTicket) {
        verifyCachedTicket(parsedTicket);
      }
    } catch (err) {
      console.error('Failed to load student auth session:', err);
    } finally {
      setLoading(false);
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
      setUser(baUser);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(baUser));
      checkTicketForUser(baUser);
    }
  }, [betterSession, checkTicketForUser]);

  const login = async (userData: StudentUser): Promise<StudentTicket | null> => {
    setUser(userData);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
    const t = await checkTicketForUser(userData);
    return t;
  };

  const logout = () => {
    setUser(null);
    setTicket(null);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(TICKET_STORAGE_KEY);
    authClient.signOut().catch(() => {});
  };

  const refreshTicket = async (): Promise<StudentTicket | null> => {
    if (!user) return null;
    return await checkTicketForUser(user);
  };

  return (
    <StudentAuthContext.Provider
      value={{
        user,
        ticket,
        loading,
        login,
        logout,
        refreshTicket,
      }}
    >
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
