"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { usePathname, useRouter } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/config";
import { getSupabaseClient } from "@/lib/supabase/client";
import { installSyncListeners } from "@/lib/sync-engine";
import { queryClient } from "@/lib/query-client";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  configured: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  configured: false,
  signOut: async () => undefined,
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(configured);

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }

    const supabase = getSupabaseClient();
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.session?.user ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [configured]);

  useEffect(() => {
    if (!user) return;
    return installSyncListeners(user.id);
  }, [user]);

  useEffect(() => {
    if (!configured || loading) return;
    if (!user && pathname !== "/login") {
      router.replace("/login");
    } else if (user && pathname === "/login") {
      router.replace("/");
    }
  }, [configured, loading, user, pathname, router]);

  const signOut = useCallback(async () => {
    if (!configured) return;
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    queryClient.clear();
    router.replace("/login");
  }, [configured, router]);

  if (configured && loading && pathname !== "/login") {
    return (
      <AuthContext.Provider value={{ user, loading, configured, signOut }}>
        <div data-session-loading="true" className="startup-loader" role="status" aria-label="Loading application" suppressHydrationWarning><span /></div>
      </AuthContext.Provider>
    );
  }

  if (configured && !user && pathname !== "/login") {
    return <AuthContext.Provider value={{ user, loading, configured, signOut }}>{null}</AuthContext.Provider>;
  }

  return (
    <AuthContext.Provider value={{ user, loading, configured, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
