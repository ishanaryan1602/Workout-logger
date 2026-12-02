"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/components/auth-provider";
import { getLocalDatabase } from "@/lib/local-db";
import { syncPendingMutations } from "@/lib/sync-engine";
import { getSyncState, subscribeSyncState } from "@/lib/sync-state";

export function SyncStatus({ contextual = false, hidePending = false }: { contextual?: boolean; hidePending?: boolean } = {}) {
  const { user } = useAuth();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const syncState = useSyncExternalStore(
    subscribeSyncState,
    () => user ? getSyncState(user.id) : "idle",
    () => "idle",
  );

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
  const label = !online ? "Offline" : syncState === "failed" ? "Sync failed" : syncState === "syncing" ? "Synchronizing" : pending > 0 && !hidePending ? `${pending} pending` : "Synced";
  if (contextual && label === "Synced") return null;
  return (
    <button
      type="button"
      title="Retry synchronization"
      aria-label={`${label}. Retry synchronization`}
      onClick={() => void syncPendingMutations(user.id)}
      className="sync-status-control"
      data-sync-status={label.toLowerCase().replace(" ", "-")}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${online && pending === 0 && syncState !== "failed" ? "bg-positive" : "bg-caution"}`} />
      <span className="inline">{label}</span>

    </button>
  );
}
