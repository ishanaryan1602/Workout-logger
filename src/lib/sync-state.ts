export type SyncState = "idle" | "syncing" | "failed";

const states = new Map<string, SyncState>();
const listeners = new Set<() => void>();

export function getSyncState(userId: string): SyncState {
  return states.get(userId) ?? "idle";
}

export function setSyncState(userId: string, state: SyncState): void {
  states.set(userId, state);
  listeners.forEach((listener) => listener());
}

export function subscribeSyncState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
