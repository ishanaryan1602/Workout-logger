import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { env, isSupabaseConfigured } from "@/lib/config";

let browserClient: SupabaseClient | null = null;

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
    this.name = "SupabaseNotConfiguredError";
  }
}

export class AuthenticationRequiredError extends Error {
  constructor() {
    super("Sign in required to access your training records.");
    this.name = "AuthenticationRequiredError";
  }
}

export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new SupabaseNotConfiguredError();
  }
  if (!browserClient) {
    browserClient = createClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      }
    );
  }
  return browserClient;
}

export async function requireAuthenticatedUser(): Promise<User> {
  const supabase = getSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    throw new AuthenticationRequiredError();
  }
  return user;
}
