import { createClient } from "@/lib/supabase/server";
import { getMigrationStatus } from "@/lib/setup/migrations";
import { getSeedStatus } from "@/lib/setup/seeds";
import {
  getSetupDbEnvDiagnostic,
  getSupabaseDbUrlRuntimeProbe,
  type SetupDbEnvDiagnostic,
  type SupabaseDbUrlRuntimeProbe,
} from "@/lib/setup/db-env-diagnostic";
import {
  getCommitteeSchemaStatus,
  type CommitteeSchemaStatus,
} from "@/lib/setup/repair-committee-schema";

const REQUIRED_TABLES = [
  "meetings",
  "action_items",
  "governance_sections",
  "institutional_decisions",
  "meeting_topics",
  "discussion_mentions",
  "governance_artifacts",
  "app_migrations",
] as const;

export type SetupStatusResponse = {
  appVersion: string;
  dbUrlConfigured: boolean;
  openaiConfigured: boolean;
  migrations: { id: string; applied: boolean; appliedAt?: string }[];
  pendingMigrationCount: number;
  seeds: { id: string; applied: boolean; appliedAt?: string }[];
  tableChecks: Record<string, boolean>;
  allTablesPresent: boolean;
  storageOk: boolean;
  lastSynthesisAt: string | null;
  error: string | null;
  dbEnvDiagnostic: SetupDbEnvDiagnostic | null;
  /** Temporary: deploy-time SUPABASE_DB_URL probe (no secrets). */
  supabaseDbUrlProbe: SupabaseDbUrlRuntimeProbe;
  committeeSchema: CommitteeSchemaStatus | null;
};

function readAppVersion(): string {
  if (process.env.npm_package_version) {
    return process.env.npm_package_version;
  }
  return "unknown";
}

export function emptySetupStatus(error: string | null = null): SetupStatusResponse {
  return {
    appVersion: readAppVersion(),
    dbUrlConfigured: Boolean(process.env.SUPABASE_DB_URL?.trim()),
    openaiConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
    migrations: [],
    pendingMigrationCount: 0,
    seeds: [],
    tableChecks: Object.fromEntries(REQUIRED_TABLES.map((t) => [t, false])),
    allTablesPresent: false,
    storageOk: false,
    lastSynthesisAt: null,
    error,
    dbEnvDiagnostic: getSetupDbEnvDiagnostic(),
    supabaseDbUrlProbe: getSupabaseDbUrlRuntimeProbe(),
    committeeSchema: null,
  };
}

export async function getSetupStatus(): Promise<SetupStatusResponse> {
  const errors: string[] = [];
  const dbUrlConfigured = Boolean(process.env.SUPABASE_DB_URL?.trim());
  const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());

  let migrations: SetupStatusResponse["migrations"] = [];
  try {
    const migrationStatus = await getMigrationStatus();
    migrations = migrationStatus.files;
    if (migrationStatus.error) errors.push(migrationStatus.error);
  } catch (e) {
    errors.push(
      e instanceof Error ? e.message : "Failed to read migration status"
    );
  }

  let seeds: SetupStatusResponse["seeds"] = [];
  if (dbUrlConfigured) {
    try {
      const seedResult = await getSeedStatus();
      seeds = seedResult.seeds;
      if (seedResult.error) errors.push(seedResult.error);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : "Failed to read seed status");
    }
  }

  const tableChecks: Record<string, boolean> = {};
  let lastSynthesisAt: string | null = null;
  let storageOk = false;

  try {
    const supabase = createClient();
    for (const table of REQUIRED_TABLES) {
      try {
        const { error } = await supabase.from(table).select("*").limit(1);
        tableChecks[table] = !error;
      } catch {
        tableChecks[table] = false;
      }
    }

    try {
      const { data, error } = await supabase.storage.listBuckets();
      storageOk =
        !error && (data ?? []).some((b) => b.name === "mccc-greens");
    } catch {
      storageOk = false;
    }

    try {
      const { data: sections } = await supabase
        .from("governance_sections")
        .select("last_synthesized_at")
        .order("last_synthesized_at", { ascending: false })
        .limit(1);
      if (sections?.[0]?.last_synthesized_at) {
        lastSynthesisAt = sections[0].last_synthesized_at;
      } else {
        const { data: art } = await supabase
          .from("governance_artifacts")
          .select("last_synthesized_at")
          .order("last_synthesized_at", { ascending: false })
          .limit(1);
        lastSynthesisAt = art?.[0]?.last_synthesized_at ?? null;
      }
    } catch {
      lastSynthesisAt = null;
    }
  } catch (e) {
    errors.push(
      e instanceof Error ? e.message : "Failed to query Supabase for setup status"
    );
    for (const table of REQUIRED_TABLES) {
      if (tableChecks[table] === undefined) tableChecks[table] = false;
    }
  }

  const pendingMigrations = migrations.filter((f) => !f.applied);

  const dbEnvDiagnostic = getSetupDbEnvDiagnostic();

  let committeeSchema: CommitteeSchemaStatus | null = null;
  if (dbUrlConfigured && dbEnvDiagnostic.connectionUrlParse === "ok") {
    try {
      committeeSchema = await getCommitteeSchemaStatus();
    } catch (e) {
      errors.push(
        e instanceof Error
          ? e.message
          : "Failed to inspect committee_members schema"
      );
    }
  }

  return {
    appVersion: readAppVersion(),
    dbUrlConfigured,
    openaiConfigured,
    migrations,
    pendingMigrationCount: pendingMigrations.length,
    seeds,
    tableChecks,
    allTablesPresent: Object.values(tableChecks).every(Boolean),
    storageOk,
    lastSynthesisAt,
    error: errors.length ? errors.join("; ") : null,
    dbEnvDiagnostic,
    supabaseDbUrlProbe: getSupabaseDbUrlRuntimeProbe(),
    committeeSchema,
  };
}

export async function verifyDatabase() {
  const status = await getSetupStatus();
  const missingTables = Object.entries(status.tableChecks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return {
    ok:
      status.allTablesPresent &&
      status.pendingMigrationCount === 0 &&
      missingTables.length === 0,
    missingTables,
    pendingMigrations: status.migrations
      .filter((m) => !m.applied)
      .map((m) => m.id),
    storageOk: status.storageOk,
  };
}
