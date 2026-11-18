import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import { carnetToEmail } from '@app360/shared';
import { supabase as defaultSupabase } from '../lib/supabase';

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  role: 'admin' | 'participant' | null;
  mustChangePassword: boolean;
  login: (identifier: string, password: string) => Promise<{ error: Error | null }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
  client?: SupabaseClient;
}

export function AuthProvider({ children, client }: AuthProviderProps) {
  const supabaseClient = client ?? defaultSupabase;

  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const role: 'admin' | 'participant' | null =
    (user?.app_metadata?.role as 'admin' | 'participant' | undefined) ?? null;

  const mustChangePassword = user?.app_metadata?.must_change_password === true;

  useEffect(() => {
    let mounted = true;

    async function initSession() {
      try {
        const { data } = await supabaseClient.auth.getSession();
        if (mounted) {
          setSession(data.session);
          setUser(data.session?.user ?? null);
        }
      } catch (err) {
        console.error('Error inicializando sesión de auth:', err);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    initSession();

    const {
      data: { subscription },
    } = supabaseClient.auth.onAuthStateChange((_event, newSession) => {
      if (mounted) {
        setSession(newSession);
        setUser(newSession?.user ?? null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabaseClient]);

  const login = async (identifier: string, password: string): Promise<{ error: Error | null }> => {
    try {
      const trimmedId = identifier.trim();
      const email = trimmedId.includes('@') ? trimmedId : carnetToEmail(trimmedId);

      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { error };
      }

      setSession(data.session);
      setUser(data.user);
      return { error: null };
    } catch (err) {
      return {
        error: err instanceof Error ? err : new Error('Error desconocido al iniciar sesión'),
      };
    }
  };

  const logout = async () => {
    await supabaseClient.auth.signOut();
    setSession(null);
    setUser(null);
  };

  const refreshSession = async () => {
    try {
      const { data } = await supabaseClient.auth.refreshSession();
      if (data?.session) {
        setSession(data.session);
        setUser(data.session.user);
      }
    } catch (err) {
      console.error('Error refrescando sesión:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        role,
        mustChangePassword,
        login,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe utilizarse dentro de un AuthProvider');
  }
  return context;
}
