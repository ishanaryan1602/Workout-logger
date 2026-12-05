"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { getLocalDatabase } from "@/lib/local-db";
import { syncPendingMutations } from "@/lib/sync-engine";
import { getSyncState, subscribeSyncState } from "@/lib/sync-state";

export function SyncStatus({ contextual = false, hidePending = false }: { contextual?: boolean; hidePending?: boolean } = {}) {
  const { user } = useAuth();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [draftSets, setDraftSets] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const track = (event: Event) => setSaving(Boolean((event as CustomEvent<boolean>).detail));
    window.addEventListener("form:draft-saving", track);
    return () => window.removeEventListener("form:draft-saving", track);
  }, []);
  const syncState = useSyncExternalStore(
    subscribeSyncState,
    () => user ? getSyncState(user.id) : "idle",
    () => "idle",
  );

  useEffect(() => {
    const update = async () => {
      setOnline(navigator.onLine);
      const db = getLocalDatabase();
      if (db && user) {
        setPending(await db.pendingMutations.where("userId").equals(user.id).count());
        if (!contextual) {
          const draft = await db.workoutDrafts.get(user.id);
          setDraftSets(
            draft
              ? draft.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0)
              : null,
          );
        }
      }
    };
    void update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("visibilitychange", update);
    window.addEventListener("form:draft-change", update);
    const interval = window.setInterval(update, 5_000);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("visibilitychange", update);
      window.removeEventListener("form:draft-change", update);
      window.clearInterval(interval);
    };
  }, [contextual, user]);

  if (!user) return null;
  const hasDraft = !contextual && draftSets !== null;
  const draftLabel = hasDraft
    ? `${draftSets} saved`
    : null;
  // Saving is a write on this device, so it shows even while offline.
  const showSaving = saving && !contextual;
  const label = showSaving
    ? "Saving…"
    : !online
    ? "Offline"
    : syncState === "failed"
      ? "Sync failed"
      : syncState === "syncing"
        ? "Synchronizing"
        : pending > 0 && !hidePending
          ? `${pending} pending`
          : draftLabel ?? "Synced";
  if (contextual && label === "Synced") return null;
  const isSyncedIdle = online && pending === 0 && syncState !== "failed" && !hasDraft;
  const shouldBlink = hasDraft && online && syncState !== "failed";
  const dotClass = isSyncedIdle ? "bg-positive" : "bg-caution";
  return (
    <button
      type="button"
      title={draftLabel ? `${draftSets} ${draftSets === 1 ? "set" : "sets"} saved on device · Retry synchronization` : "Retry synchronization"}
      aria-label={`${label}. Retry synchronization`}
      onClick={() => void syncPendingMutations(user.id)}
      className="sync-status-control"
      data-sync-status={label.toLowerCase().replace(" ", "-")}
    >
      {showSaving ? <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden="true" /> : <span className="relative flex h-1.5 w-1.5">
        {shouldBlink && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-caution opacity-75" />
        )}
        <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${dotClass}`} />
      </span>}
      <span className="inline">{label}</span>
    </button>
  );
}
