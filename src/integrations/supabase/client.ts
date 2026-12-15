// Demo copy: `supabase` is the built-in demo database client (src/demo), which
// keeps all data in this browser. It offers the same calls the app uses.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { SUPABASE_PROJECT_REF } from './env';
import { demoClient, setSessionKey } from '@/demo/client';

function authStorageKey() {
  if (typeof window === "undefined") return `sb-${SUPABASE_PROJECT_REF}-auth-token`;
  const environment = window.location.hostname.replace(/[^a-z0-9.-]/gi, "-").toLowerCase();
  return `sb-${SUPABASE_PROJECT_REF}-auth-token-${environment}`;
}

// Same key the app's session helpers read (see lib/authRecovery.ts).
setSessionKey(authStorageKey());

// Import the client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = demoClient as unknown as SupabaseClient<Database>;
