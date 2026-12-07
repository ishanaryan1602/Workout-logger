import { getSupabaseClient } from "@/lib/supabase/client";

/** Permanently deletes the signed-in user and, by cascade, all their workouts and measurements. */
export async function deleteOwnAccount() {
  const { error } = await getSupabaseClient().rpc("delete_own_account");
  if (error) throw error;
}
