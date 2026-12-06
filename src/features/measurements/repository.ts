import { serialize } from "@/lib/serialize";
import { measurementSchema } from "@/features/workouts/schemas";
import { isSupabaseConfigured } from "@/lib/config";
import { AuthenticationRequiredError, getSupabaseClient, requireAuthenticatedUser } from "@/lib/supabase/client";
import { readLocalMeasurements, writeLocalMeasurements } from "@/lib/local-cache";
import { deleteLocalMeasurement, saveLocalMeasurement } from "@/lib/local-mutations";
import { isLocalStorageAvailable, newMutationId } from "@/lib/local-db";
import { syncPendingMutations } from "@/lib/sync-engine";
import { queryClient, queryKeys } from "@/lib/query-client";
import type { MeasurementRecord } from "@/types";

export type MeasurementRow = {
  id: string;
  measured_at: string;
  body_weight_kg: number | string | null;
  left_arm_cm: number | string | null;
  right_arm_cm: number | string | null;
  chest_cm: number | string | null;
  waist_cm: number | string | null;
  shoulders_cm: number | string | null;
  left_thigh_cm: number | string | null;
  right_thigh_cm: number | string | null;
  notes: string | null;
};

export type SaveMeasurementInput = {
  measuredAt: string;
  bodyWeightKg?: number;
  leftArmCm?: number;
  rightArmCm?: number;
  chestCm?: number;
  waistCm?: number;
  shouldersCm?: number;
  leftThighCm?: number;
  rightThighCm?: number;
  notes?: string;
};

function toOptionalNumber(value: number | string | null | undefined): number | undefined {
  if (value == null || value === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function mapMeasurementRowToRecord(row: MeasurementRow): MeasurementRecord {
  return {
    id: row.id,
    measuredAt: row.measured_at,
    bodyWeightKg: toOptionalNumber(row.body_weight_kg),
    leftArmCm: toOptionalNumber(row.left_arm_cm),
    rightArmCm: toOptionalNumber(row.right_arm_cm),
    chestCm: toOptionalNumber(row.chest_cm),
    waistCm: toOptionalNumber(row.waist_cm),
    shouldersCm: toOptionalNumber(row.shoulders_cm),
    leftThighCm: toOptionalNumber(row.left_thigh_cm),
    rightThighCm: toOptionalNumber(row.right_thigh_cm),
    notes: row.notes ?? undefined,
  };
}

function toDbColumns(payload: ReturnType<typeof measurementSchema.parse>) {
  return {
    measured_at: payload.measuredAt.toISOString(),
    body_weight_kg: payload.bodyWeightKg ?? null,
    left_arm_cm: payload.leftArmCm ?? null,
    right_arm_cm: payload.rightArmCm ?? null,
    chest_cm: payload.chestCm ?? null,
    waist_cm: payload.waistCm ?? null,
    shoulders_cm: payload.shouldersCm ?? null,
    left_thigh_cm: payload.leftThighCm ?? null,
    right_thigh_cm: payload.rightThighCm ?? null,
    notes: payload.notes ?? null,
    updated_at: new Date().toISOString(),
  };
}

export class MeasurementDateTakenError extends Error {
  constructor() {
    super("That date already has a check-in. Pick another date.");
  }
}

export const MEASUREMENTS_REFRESHED_EVENT = "form:measurements-refreshed";

let listCache: { userId: string; expires: number; promise: Promise<MeasurementRecord[]> } | undefined;
function invalidateList() { listCache = undefined; }

export async function listMeasurements(): Promise<MeasurementRecord[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = getSupabaseClient();
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) {
    invalidateList();
    throw new AuthenticationRequiredError();
  }
  const userId = session.user.id;
  const cached = queryClient.getQueryData<MeasurementRecord[]>(queryKeys.measurements(userId));
  const cacheAge = queryClient.getQueryState(queryKeys.measurements(userId))?.dataUpdatedAt ?? 0;
  if (!isLocalStorageAvailable() && cached && Date.now() - cacheAge < 30_000) return cached;
  if (!isLocalStorageAvailable() && cached) {
    void refreshMeasurements(userId);
    return cached;
  }
  const local = await readLocalMeasurements(userId);
  if (local.length > 0) {
    queryClient.setQueryData(queryKeys.measurements(userId), local);
    // The phone copy is shown first; tell open screens when the server copy added or changed rows.
    void refreshMeasurements(userId).then((fresh) => {
      if (fresh.length !== local.length && typeof window !== "undefined") window.dispatchEvent(new Event(MEASUREMENTS_REFRESHED_EVENT));
    }).catch(() => undefined);
    return local;
  }
  return refreshMeasurements(userId);
}

async function refreshMeasurements(userId: string): Promise<MeasurementRecord[]> {
  const supabase = getSupabaseClient();
  if (listCache?.userId === userId && listCache.expires > Date.now()) return listCache.promise;
  const promise = (async () => {
    const { data, error } = await supabase.from("measurements").select("*").eq("user_id", userId).order("measured_at", { ascending: false });
    if (error) throw error;
    const records = (data as MeasurementRow[]).map(mapMeasurementRowToRecord);
    await writeLocalMeasurements(userId, records);
    const current = await readLocalMeasurements(userId);
    const visible = current.length > 0 || records.length === 0 ? current : records;
    queryClient.setQueryData(queryKeys.measurements(userId), visible);
    return visible;
  })();
  listCache = { userId, expires: Date.now() + 30000, promise };
  try { return await promise; } catch (error) { if (listCache?.promise === promise) invalidateList(); throw error; }
}

// Serialized: two quick saves of one day must see each other, or each mints its own id.
export const upsertMeasurement = serialize(async (input: SaveMeasurementInput): Promise<MeasurementRecord> => {
  invalidateList();
  const payload = measurementSchema.parse(input);
  const user = await requireAuthenticatedUser();
  const existing = (await readLocalMeasurements(user.id)).find(
    (measurement) => new Date(measurement.measuredAt).toISOString().slice(0, 10) === payload.measuredAt.toISOString().slice(0, 10),
  );
  const localMeasurement: MeasurementRecord = {
    id: existing?.id ?? newMutationId(),
    measuredAt: payload.measuredAt.toISOString(),
    bodyWeightKg: payload.bodyWeightKg,
    leftArmCm: payload.leftArmCm,
    rightArmCm: payload.rightArmCm,
    chestCm: payload.chestCm,
    waistCm: payload.waistCm,
    shouldersCm: payload.shouldersCm,
    leftThighCm: payload.leftThighCm,
    rightThighCm: payload.rightThighCm,
    notes: payload.notes,
  };
  if (await saveLocalMeasurement(user.id, localMeasurement, "measurement.upsert", { input: payload, id: localMeasurement.id })) {
    queryClient.setQueryData<MeasurementRecord[]>(queryKeys.measurements(user.id), (rows = []) => [localMeasurement, ...rows.filter((row) => row.id !== localMeasurement.id)]);
    void syncPendingMutations(user.id);
    return localMeasurement;
  }
  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from("measurements")
    .upsert(
      {
        user_id: user.id,
        ...toDbColumns(payload),
      },
      { onConflict: "user_id,measured_date" }
    )
    .select("*")
    .single();

  if (error || !data) throw error ?? new Error("Failed to save measurement");
  invalidateList();
  return mapMeasurementRowToRecord(data as MeasurementRow);
});

export async function updateMeasurement(
  id: string,
  input: SaveMeasurementInput
): Promise<MeasurementRecord> {
  invalidateList();
  const payload = measurementSchema.parse(input);
  const user = await requireAuthenticatedUser();
  const day = payload.measuredAt.toISOString().slice(0, 10);
  // One check-in per date: catch it here, or the queued edit can never sync.
  if ((await readLocalMeasurements(user.id)).some((row) => row.id !== id && row.measuredAt.slice(0, 10) === day)) {
    throw new MeasurementDateTakenError();
  }
  const localMeasurement: MeasurementRecord = {
    id,
    measuredAt: payload.measuredAt.toISOString(),
    bodyWeightKg: payload.bodyWeightKg,
    leftArmCm: payload.leftArmCm,
    rightArmCm: payload.rightArmCm,
    chestCm: payload.chestCm,
    waistCm: payload.waistCm,
    shouldersCm: payload.shouldersCm,
    leftThighCm: payload.leftThighCm,
    rightThighCm: payload.rightThighCm,
    notes: payload.notes,
  };
  if (await saveLocalMeasurement(user.id, localMeasurement, "measurement.update", { input: payload, id })) {
    queryClient.setQueryData<MeasurementRecord[]>(queryKeys.measurements(user.id), (rows = []) => rows.map((row) => row.id === id ? localMeasurement : row));
    void syncPendingMutations(user.id);
    return localMeasurement;
  }
  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from("measurements")
    .update(toDbColumns(payload))
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) throw error ?? new Error("Measurement not found");
  invalidateList();
  return mapMeasurementRowToRecord(data as MeasurementRow);
}

export async function deleteMeasurement(id: string): Promise<void> {
  invalidateList();
  const user = await requireAuthenticatedUser();
  if (await deleteLocalMeasurement(user.id, id)) {
    queryClient.setQueryData<MeasurementRecord[]>(queryKeys.measurements(user.id), (rows = []) => rows.filter((row) => row.id !== id));
    void syncPendingMutations(user.id);
    return;
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("measurements").delete().eq("id", id);
  if (error) throw error;
  invalidateList();
}
