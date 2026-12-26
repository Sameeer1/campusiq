import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

function getConfigError() {
  if (!supabaseUrl || !supabaseKey) {
    return "Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment variables, then redeploy.";
  }
  if (
    supabaseUrl.includes("YOUR_PROJECT") ||
    supabaseKey.includes("YOUR_SUPABASE")
  ) {
    return "Supabase environment variables still contain placeholder values. Update VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.";
  }
  return null;
}

export const supabaseConfigError = getConfigError();

export const supabase = supabaseConfigError
  ? null
  : createClient(supabaseUrl, supabaseKey);
