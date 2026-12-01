// Supabase configuration. The publishable key is safe for frontend use;
// data security is enforced by Row Level Security (see sql/supabase_setup.sql).
const SUPABASE_URL = "https://oemjyzukkmdzpueljfog.supabase.co";
const SUPABASE_KEY = "sb_publishable_JzWJmpsNccNxtRtXOCoE3A_QOj2tuo8";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});