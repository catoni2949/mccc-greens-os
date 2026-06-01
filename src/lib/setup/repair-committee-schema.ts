import fs from "fs";
import path from "path";
import { createSetupSql } from "@/lib/setup/db";

const MIGRATION_013 = "013_committee_roster_types.sql";

/** Same statements as supabase/migrations/013_committee_roster_types.sql (idempotent). */
const REPAIR_COMMITTEE_SCHEMA_SQL = `
alter table committee_members
  add column if not exists member_type text not null default 'committee';

update committee_members
set status = lower(trim(status))
where status is not null;

update committee_members
set status = case
  when lower(trim(status)) in ('inactive', 'alumni') then 'inactive'
  else 'active'
end;

alter table committee_members
  alter column status set default 'active';

alter table committee_members
  drop constraint if exists committee_members_member_type_check;

alter table committee_members
  add constraint committee_members_member_type_check
  check (
    member_type in (
      'committee',
      'staff',
      'board_liaison',
      'advisor',
      'former'
    )
  );

alter table committee_members
  drop constraint if exists committee_members_status_check;

alter table committee_members
  add constraint committee_members_status_check
  check (status in ('active', 'inactive'));

comment on column committee_members.member_type is 'committee | staff | board_liaison | advisor | former';
`;

export type CommitteeSchemaStatus = {
  tableExists: boolean;
  memberTypeColumn: boolean;
  memberTypeCheck: boolean;
  statusCheck: boolean;
  readyForRosterSeed: boolean;
  migration013Recorded: boolean;
};

export async function getCommitteeSchemaStatus(): Promise<CommitteeSchemaStatus> {
  const sql = createSetupSql({ statusProbe: true });
  try {
    const [tableRow] = await sql<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'committee_members'
      ) AS exists
    `;
    const tableExists = Boolean(tableRow?.exists);

    if (!tableExists) {
      return {
        tableExists: false,
        memberTypeColumn: false,
        memberTypeCheck: false,
        statusCheck: false,
        readyForRosterSeed: false,
        migration013Recorded: false,
      };
    }

    const [colRow] = await sql<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'committee_members'
          AND column_name = 'member_type'
      ) AS exists
    `;
    const memberTypeColumn = Boolean(colRow?.exists);

    const constraints = await sql<{ name: string }[]>`
      SELECT conname AS name
      FROM pg_constraint
      WHERE conrelid = 'public.committee_members'::regclass
        AND contype = 'c'
    `;
    const names = new Set(constraints.map((c) => c.name));
    const memberTypeCheck = names.has("committee_members_member_type_check");
    const statusCheck = names.has("committee_members_status_check");

    let migration013Recorded = false;
    try {
      await sql.unsafe(`
        CREATE TABLE IF NOT EXISTS app_migrations (
          id text PRIMARY KEY,
          applied_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      const [migRow] = await sql<{ exists: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM app_migrations WHERE id = ${MIGRATION_013}
        ) AS exists
      `;
      migration013Recorded = Boolean(migRow?.exists);
    } catch {
      migration013Recorded = false;
    }

    return {
      tableExists: true,
      memberTypeColumn,
      memberTypeCheck,
      statusCheck,
      readyForRosterSeed:
        memberTypeColumn && memberTypeCheck && statusCheck,
      migration013Recorded,
    };
  } finally {
    await sql.end({ timeout: 8 });
  }
}

export type RepairCommitteeSchemaResult = {
  applied: boolean;
  steps: string[];
  statusAfter: CommitteeSchemaStatus;
};

export async function repairCommitteeSchema(): Promise<RepairCommitteeSchemaResult> {
  const sql = createSetupSql();
  const steps: string[] = [];

  try {
    const before = await getCommitteeSchemaStatus();
    if (!before.tableExists) {
      throw new Error("committee_members table does not exist");
    }
    if (before.readyForRosterSeed) {
      return { applied: false, steps: ["already ready"], statusAfter: before };
    }

    const migrationPath = path.join(
      process.cwd(),
      "supabase",
      "migrations",
      MIGRATION_013
    );
    const body = fs.existsSync(migrationPath)
      ? fs.readFileSync(migrationPath, "utf8")
      : REPAIR_COMMITTEE_SCHEMA_SQL;

    await sql.unsafe(body);
    steps.push("applied 013 committee roster schema (member_type, status checks)");

    if (!before.migration013Recorded) {
      await sql.unsafe(`
        CREATE TABLE IF NOT EXISTS app_migrations (
          id text PRIMARY KEY,
          applied_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      await sql`
        INSERT INTO app_migrations (id)
        VALUES (${MIGRATION_013})
        ON CONFLICT (id) DO NOTHING
      `;
      steps.push("recorded 013 in app_migrations (tracking only)");
    }

    const after = await getCommitteeSchemaStatus();
    if (!after.readyForRosterSeed) {
      throw new Error(
        "Repair ran but committee_members schema is still incomplete"
      );
    }

    return { applied: true, steps, statusAfter: after };
  } finally {
    await sql.end({ timeout: 20 });
  }
}
