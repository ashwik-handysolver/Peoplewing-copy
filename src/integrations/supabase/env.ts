// Demo copy: the app runs on the built-in demo database (src/demo), not on
// Supabase. There is no server address or key.

export const SUPABASE_URL = "http://demo.localhost";
export const SUPABASE_PUBLISHABLE_KEY = "demo";

/** Short id used in browser storage keys, so this copy never shares saved sign-ins with another. */
export const SUPABASE_PROJECT_REF = "demo";
