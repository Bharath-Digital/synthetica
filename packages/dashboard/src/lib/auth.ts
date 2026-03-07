/**
 * Client-side auth module
 * Re-exports auth functions from supabase.ts for convenience
 */
export {
  supabase,
  getSession,
  getUser,
  getAccessToken,
  signIn,
  signUp,
  signInWithGoogle,
  signOut,
  resetPassword,
  useAuth,
  type AuthResult,
  type AuthState,
  type UseAuthReturn,
} from './supabase';
