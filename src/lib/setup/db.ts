import postgres from "postgres";

export function getSetupDbUrl(): string | null {
  const url = process.env.SUPABASE_DB_URL?.trim();
  return url || null;
}

/** Shorter timeout for read-only setup status probes (avoids hanging the setup page). */
export function createSetupSql(options?: { statusProbe?: boolean }) {
  const url = getSetupDbUrl();
  if (!url) {
    throw new Error("SUPABASE_DB_URL is not configured");
  }
  return postgres(url, {
    max: 1,
    idle_timeout: 10,
    connect_timeout: options?.statusProbe ? 8 : 30,
  });
}
