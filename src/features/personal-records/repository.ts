import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/config";

export type PersonalRecord = { weight: number; repetitions: number };

let recordsPromise: Promise<Map<string, PersonalRecord>> | undefined;

/** The signed-in user's saved PRs by exercise id (RLS limits rows to the user). Empty on any failure. */
export function listPersonalRecords(): Promise<Map<string, PersonalRecord>> {
  if (!isSupabaseConfigured()) return Promise.resolve(new Map());
  recordsPromise ??= (async () => {
    const { data, error } = await getSupabaseClient().from("personal_records").select("exercise_id, weight, repetitions");
    if (error) throw error;
    return new Map((data ?? []).map((row) => [row.exercise_id as string, { weight: Number(row.weight), repetitions: Number(row.repetitions) }]));
  })().catch((error: unknown) => {
    recordsPromise = undefined;
    console.error("[FORM] personal records unavailable", error);
    return new Map<string, PersonalRecord>();
  });
  return recordsPromise;
}
