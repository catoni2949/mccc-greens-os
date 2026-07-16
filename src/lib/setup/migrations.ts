import fs from "fs";
import path from "path";
import { createSetupSql } from "@/lib/setup/db";
import {
  getSetupDbEnvDiagnostic,
  isInvalidUrlConnectionError,
  setupDbConnectionErrorMessage,
} from "@/lib/setup/db-env-diagnostic";

const BOOTSTRAP = `
CREATE TABLE IF NOT EXISTS app_migrations (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
`;

/** Fallback when migration files are not on disk (e.g. serverless bundle). */
export const KNOWN_MIGRATION_FILES = [
  "001_initial_schema.sql",
  "002_storage_meeting_files.sql",
  "003_authenticated_crud_policies.sql",
  "004_operational_memory.sql",
  "005_operational_memory_policies.sql",
  "006_governance_continuity.sql",
  "007_governance_policies.sql",
  "008_institutional_decisions.sql",
  "009_institutional_decisions_policies.sql",
  "010_governance_synthesis.sql",
  "011_governance_artifacts_policies.sql",
  "012_import_source_excerpt.sql",
  "013_committee_roster_types.sql",
  "014_committee_lifecycle_operations.sql",
  "015_institutional_doctrine.sql",
  "016_strategic_plan_import.sql",
  "017_strategic_plan_review_snapshot.sql",
  "018_profiles_access_hardening.sql",
] as const;

export type MigrationFileStatus = {
  id: string;
  applied: boolean;
  appliedAt?: string;
};

export function listMigrationFiles(): string[] {
  try {
    const dir = path.join(process.cwd(), "supabase", "migrations");
    if (!fs.existsSync(dir)) {
      return [...KNOWN_MIGRATION_FILES];
    }
    const fromDisk = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    return fromDisk.length > 0 ? fromDisk : [...KNOWN_MIGRATION_FILES];
  } catch {
    return [...KNOWN_MIGRATION_FILES];
  }
}

export async function getAppliedMigrationIds(): Promise<string[]> {
  const sql = createSetupSql({ statusProbe: true });
  try {
    await sql.unsafe(BOOTSTRAP);
    const rows = await sql<{ id: string }[]>`
      SELECT id FROM app_migrations ORDER BY id
    `;
    return rows.map((r) => r.id);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

export async function getMigrationStatus(): Promise<{
  files: MigrationFileStatus[];
  dbConfigured: boolean;
  error?: string;
}> {
  const dbConfigured = Boolean(process.env.SUPABASE_DB_URL?.trim());
  const files = listMigrationFiles();
  if (!dbConfigured) {
    return {
      dbConfigured: false,
      files: files.map((id) => ({ id, applied: false })),
    };
  }
  try {
    const applied = new Set(await getAppliedMigrationIds());
    const sql = createSetupSql({ statusProbe: true });
    let appliedAtMap = new Map<string, string>();
    try {
      const rows = await sql<{ id: string; applied_at: Date }[]>`
        SELECT id, applied_at FROM app_migrations
      `;
      appliedAtMap = new Map(
        rows.map((r) => [r.id, r.applied_at.toISOString()])
      );
    } finally {
      await sql.end({ timeout: 5 });
    }
    return {
      dbConfigured: true,
      files: files.map((id) => ({
        id,
        applied: applied.has(id),
        appliedAt: appliedAtMap.get(id),
      })),
    };
  } catch (e) {
    let message =
      e instanceof Error ? e.message : "Migration status unavailable";
    if (isInvalidUrlConnectionError(message)) {
      message = setupDbConnectionErrorMessage(getSetupDbEnvDiagnostic());
    }
    return {
      dbConfigured: true,
      files: files.map((id) => ({ id, applied: false })),
      error: message,
    };
  }
}

export type RunMigrationResult = {
  applied: string[];
  skipped: string[];
  failed?: { id: string; message: string };
};

export async function runPendingMigrations(): Promise<RunMigrationResult> {
  const sql = createSetupSql();
  const dir = path.join(process.cwd(), "supabase", "migrations");
  const result: RunMigrationResult = { applied: [], skipped: [] };

  try {
    await sql.unsafe(BOOTSTRAP);
    const appliedRows = await sql<{ id: string }[]>`
      SELECT id FROM app_migrations
    `;
    const applied = new Set(appliedRows.map((r) => r.id));

    for (const id of listMigrationFiles()) {
      if (applied.has(id)) {
        result.skipped.push(id);
        continue;
      }
      const filePath = path.join(dir, id);
      if (!fs.existsSync(filePath)) {
        result.failed = {
          id,
          message: `Migration file not found on server: ${id}`,
        };
        return result;
      }
      const body = fs.readFileSync(filePath, "utf8");
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(body);
          await tx`
            INSERT INTO app_migrations (id) VALUES (${id})
          `;
        });
        result.applied.push(id);
      } catch (e) {
        const message = e instanceof Error ? e.message : "Migration failed";
        result.failed = { id, message };
        return result;
      }
    }
    return result;
  } finally {
    await sql.end({ timeout: 30 });
  }
}

export type MarkMigrationsAppliedResult = {
  insertedCount: number;
  insertedIds: string[];
  skippedIds: string[];
};

/** Record migration files as applied without running SQL (repair empty app_migrations). */
export async function markMigrationsApplied(): Promise<MarkMigrationsAppliedResult> {
  const sql = createSetupSql({ statusProbe: true });
  const files = listMigrationFiles();
  const insertedIds: string[] = [];
  const skippedIds: string[] = [];

  try {
    await sql.unsafe(BOOTSTRAP);
    const appliedRows = await sql<{ id: string }[]>`
      SELECT id FROM app_migrations
    `;
    const applied = new Set(appliedRows.map((r) => r.id));

    for (const id of files) {
      if (applied.has(id)) {
        skippedIds.push(id);
        continue;
      }
      const inserted = await sql<{ id: string }[]>`
        INSERT INTO app_migrations (id) VALUES (${id})
        ON CONFLICT (id) DO NOTHING
        RETURNING id
      `;
      if (inserted.length > 0) {
        insertedIds.push(id);
        applied.add(id);
      } else {
        skippedIds.push(id);
      }
    }

    return {
      insertedCount: insertedIds.length,
      insertedIds,
      skippedIds,
    };
  } finally {
    await sql.end({ timeout: 10 });
  }
}
