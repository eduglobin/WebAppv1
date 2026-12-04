import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase env vars. Copy frontend/.env.example → frontend/.env and fill in the values.'
  );
}

/**
 * Singleton Supabase client.
 *
 * Usage:
 *   import { supabase } from '@/lib/supabase';
 *
 *   // Auth
 *   const { data, error } = await supabase.auth.signInWithPassword({ email, password });
 *
 *   // Get current session JWT for API calls
 *   const { data: { session } } = await supabase.auth.getSession();
 *   const jwt = session?.access_token;
 */
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // Persist session in localStorage (default — fine for web)
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

/**
 * Signs out locally without blocking on a remote /auth/v1/logout round-trip,
 * and purges any lingering Supabase auth tokens from Web Storage.
 */
export async function signOutSafely(): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Fall through to storage cleanup
  }
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
        localStorage.removeItem(key);
      }
    }
    sessionStorage.clear();
  } catch {
    // Ignore storage access errors
  }
}
