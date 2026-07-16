import type { SupabaseClient } from "@supabase/supabase-js";

export const PROFILE_SETUP_REQUIRED_CODE = "PROFILE_SETUP_REQUIRED" as const;

export const PROFILE_SETUP_REQUIRED_MESSAGE =
  "An administrator must initialize your user profile before Strategic Plan import can proceed.";

/**
 * Read-only check that the authenticated user already has a public.profiles row.
 * Does not create or update profiles.
 */
export async function currentUserProfileExists(
  supabase: SupabaseClient,
  userId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.id === userId;
}

export function profileSetupRequiredBody() {
  return {
    code: PROFILE_SETUP_REQUIRED_CODE,
    error: PROFILE_SETUP_REQUIRED_MESSAGE,
  };
}
