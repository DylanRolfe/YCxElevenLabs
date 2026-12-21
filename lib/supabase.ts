// Browser Supabase client. Cookie session so login survives a refresh.
import { createBrowserClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anonKey);

// Fallback values keep the module importable when env is missing; pages show
// a setup banner instead of crashing.
export const supabase = createBrowserClient(
  url || "http://localhost:54321",
  anonKey || "missing-anon-key",
);
