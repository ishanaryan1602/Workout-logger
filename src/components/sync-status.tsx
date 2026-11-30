"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { getLocalDatabase } from "@/lib/local-db";
import { syncPendingMutations } from "@/lib/sync-engine";

export function SyncStatus() {
  const { user } = useAuth();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    const update = async () => {
      setOnline(navigator.onLine);
      const db = getLocalDatabase();
      if (db && user) setPending(await db.pendingMutations.where("userId").equals(user.id).count());
    };
    void update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("visibilitychange", update);
    const interval = window.setInterval(update, 5_000);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("visibilitychange", update);
      window.clearInterval(interval);
    };
  }, [user]);

  if (!user) return null;
  const label = !online ? "Offline" : pending > 0 ? `${pending} pending` : "Synced";
  return (
    <button
      type="button"
      title="Retry synchronization"
      aria-label={`${label}. Retry synchronization`}
      onClick={() => void syncPendingMutations(user.id)}
      className="topnav-action-secondary inline-flex items-center gap-1.5"
      data-sync-status={label.toLowerCase().replace(" ", "-")}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${online && pending === 0 ? "bg-positive" : "bg-caution"}`} />
      <span className="hidden sm:inline">{label}</span>
      {pending > 0 && <RefreshCw className="h-3 w-3" aria-hidden="true" />}
    </button>
  );
}
