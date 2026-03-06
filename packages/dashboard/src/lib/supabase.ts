import { createClient } from '@supabase/supabase-js';
import { logger } from './logger';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key';

if (typeof window !== 'undefined') {
  // Only warn at runtime in browser, not during static build
  if (supabaseUrl === 'https://placeholder.supabase.co') {
    logger.warn('NEXT_PUBLIC_SUPABASE_URL not set — auth will not work');
  }
  if (supabaseAnonKey === 'placeholder-key') {
    logger.warn('NEXT_PUBLIC_SUPABASE_ANON_KEY not set — auth will not work');
  }
}

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey,
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  }
);

export async function getSession() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session;
}

export async function getUser() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    logger.error('Error signing out:', error);
    throw error;
  }
}

export async function getAccessToken(): Promise<string | null> {
  const session = await getSession();
  return session?.access_token || null;
}
