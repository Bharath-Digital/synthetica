import { createClient, type Session, type User, type AuthError } from '@supabase/supabase-js';
import { useEffect, useState, useCallback } from 'react';
import { logger } from './logger';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key';

if (typeof window !== 'undefined') {
  if (supabaseUrl === 'https://placeholder.supabase.co') {
    logger.warn('NEXT_PUBLIC_SUPABASE_URL not set — auth will not work');
  }
  if (supabaseAnonKey === 'placeholder-key') {
    logger.warn('NEXT_PUBLIC_SUPABASE_ANON_KEY not set — auth will not work');
  }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

// ============================================
// Auth Functions
// ============================================

export async function getSession(): Promise<Session | null> {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}

export async function getUser(): Promise<User | null> {
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export async function getAccessToken(): Promise<string | null> {
  const session = await getSession();
  return session?.access_token || null;
}

export interface AuthResult {
  success: boolean;
  error?: string;
}

export async function signIn(email: string, password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    logger.error('Sign in error:', error);
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function signUp(email: string, password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: typeof window !== 'undefined'
        ? `${window.location.origin}/dashboard`
        : undefined,
    },
  });
  if (error) {
    logger.error('Sign up error:', error);
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function signInWithGoogle(): Promise<AuthResult> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: typeof window !== 'undefined'
        ? `${window.location.origin}/dashboard`
        : undefined,
    },
  });
  if (error) {
    logger.error('Google sign in error:', error);
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) {
    logger.error('Error signing out:', error);
    throw error;
  }
}

export async function resetPassword(email: string): Promise<AuthResult> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: typeof window !== 'undefined'
      ? `${window.location.origin}/reset-password`
      : undefined,
  });
  if (error) {
    logger.error('Password reset error:', error);
    return { success: false, error: error.message };
  }
  return { success: true };
}

// ============================================
// useAuth Hook
// ============================================

export interface AuthState {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  error: AuthError | null;
}

export interface UseAuthReturn extends AuthState {
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

export function useAuth(): UseAuthReturn {
  const [state, setState] = useState<AuthState>({
    user: null,
    session: null,
    isLoading: true,
    error: null,
  });

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      setState({
        user: session?.user ?? null,
        session,
        isLoading: false,
        error: error,
      });
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setState((prev) => ({
          ...prev,
          user: session?.user ?? null,
          session,
          isLoading: false,
        }));
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const refreshSession = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true }));
    const { data: { session }, error } = await supabase.auth.refreshSession();
    setState({
      user: session?.user ?? null,
      session,
      isLoading: false,
      error,
    });
  }, []);

  const handleSignIn = useCallback(async (email: string, password: string) => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    const result = await signIn(email, password);
    if (!result.success) {
      setState((prev) => ({ ...prev, isLoading: false }));
    }
    return result;
  }, []);

  const handleSignUp = useCallback(async (email: string, password: string) => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    const result = await signUp(email, password);
    setState((prev) => ({ ...prev, isLoading: false }));
    return result;
  }, []);

  const handleSignInWithGoogle = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    const result = await signInWithGoogle();
    if (!result.success) {
      setState((prev) => ({ ...prev, isLoading: false }));
    }
    return result;
  }, []);

  const handleSignOut = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true }));
    await signOut();
    setState({
      user: null,
      session: null,
      isLoading: false,
      error: null,
    });
  }, []);

  return {
    ...state,
    signIn: handleSignIn,
    signUp: handleSignUp,
    signInWithGoogle: handleSignInWithGoogle,
    signOut: handleSignOut,
    refreshSession,
  };
}
