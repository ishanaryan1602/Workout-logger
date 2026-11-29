import { measurementSchema } from "@/features/workouts/schemas";
import { isSupabaseConfigured } from "@/lib/config";
import { getSupabaseClient, requireAuthenticatedUser } from "@/lib/supabase/client";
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

export async function listMeasurements(): Promise<MeasurementRecord[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = getSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("measurements")
    .select("*")
    .order("measured_at", { ascending: false });

  if (error) throw error;
  return (data as MeasurementRow[]).map(mapMeasurementRowToRecord);
}

export async function upsertMeasurement(input: SaveMeasurementInput): Promise<MeasurementRecord> {
  const payload = measurementSchema.parse(input);
  const user = await requireAuthenticatedUser();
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
  return mapMeasurementRowToRecord(data as MeasurementRow);
}

export async function updateMeasurement(
  id: string,
  input: SaveMeasurementInput
): Promise<MeasurementRecord> {
  const payload = measurementSchema.parse(input);
  await requireAuthenticatedUser();
  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from("measurements")
    .update(toDbColumns(payload))
    .eq("id", id)
    .select("*")
    .single();

  if (error || !data) throw error ?? new Error("Measurement not found");
  return mapMeasurementRowToRecord(data as MeasurementRow);
}

export async function deleteMeasurement(id: string): Promise<void> {
  await requireAuthenticatedUser();
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("measurements").delete().eq("id", id);
  if (error) throw error;
}
