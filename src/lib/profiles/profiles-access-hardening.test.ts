import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const MIGRATION_PATH = path.join(
  process.cwd(),
  "supabase/migrations/018_profiles_access_hardening.sql"
);

function readMigration(): string {
  return fs.readFileSync(MIGRATION_PATH, "utf8");
}

test("migration 018 encodes Model 1 privilege and RLS boundary", () => {
  const sql = readMigration();
  assert.match(sql, /profiles_role_check/);
  assert.match(sql, /role in \(\s*'committee',\s*'chair',\s*'admin'\s*\)/);
  assert.match(sql, /set search_path = ''/);
  assert.match(sql, /insert into public\.profiles \(id, email, full_name\)/);
  assert.match(sql, /security definer/i);
  assert.match(sql, /revoke all on table public\.profiles from public/i);
  assert.match(sql, /revoke all on table public\.profiles from anon/i);
  assert.match(sql, /revoke all on table public\.profiles from authenticated/i);
  assert.match(sql, /grant select on table public\.profiles to authenticated/i);
  assert.doesNotMatch(sql, /grant insert/i);
  assert.doesNotMatch(sql, /grant update/i);
  assert.doesNotMatch(sql, /grant delete/i);
  assert.match(sql, /enable row level security/i);
  assert.match(
    sql,
    /create policy "authenticated_select_own_profile"/i
  );
  assert.match(sql, /using \(id = auth\.uid\(\)\)/);
  assert.doesNotMatch(sql, /for insert/i);
  assert.doesNotMatch(sql, /for update/i);
  assert.doesNotMatch(sql, /for delete/i);
  assert.doesNotMatch(sql, /to anon/i);
});

test("KNOWN_MIGRATION_FILES registers 018 after 017", () => {
  const migrationsTs = fs.readFileSync(
    path.join(process.cwd(), "src/lib/setup/migrations.ts"),
    "utf8"
  );
  assert.match(migrationsTs, /017_strategic_plan_review_snapshot\.sql/);
  assert.match(migrationsTs, /018_profiles_access_hardening\.sql/);
  const idx017 = migrationsTs.indexOf("017_strategic_plan_review_snapshot.sql");
  const idx018 = migrationsTs.indexOf("018_profiles_access_hardening.sql");
  assert.ok(idx017 > 0 && idx018 > idx017);
});

test("migration 017 remains untouched by this change", () => {
  const sql = fs.readFileSync(
    path.join(
      process.cwd(),
      "supabase/migrations/017_strategic_plan_review_snapshot.sql"
    ),
    "utf8"
  );
  assert.match(sql, /strategic_plan_review_batches/);
  assert.match(sql, /authenticated_select_strategic_plan_review_batches/);
  assert.doesNotMatch(sql, /profiles_role_check/);
  assert.doesNotMatch(sql, /018_profiles/);
});

function findBinary(names: string[]): string | null {
  for (const name of names) {
    const which = spawnSync("which", [name], { encoding: "utf8" });
    if (which.status === 0 && which.stdout.trim()) {
      return which.stdout.trim();
    }
  }
  return null;
}

test("isolated disposable database validates role constraint, Model 1 grants, and hardened signup trigger", async (t) => {
  const initdb = findBinary(["initdb"]);
  const pgCtl = findBinary(["pg_ctl"]);
  const psql = findBinary(["psql"]);
  if (!initdb || !pgCtl || !psql) {
    t.skip("local PostgreSQL tools are unavailable for disposable cluster");
    return;
  }

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mccc-profiles-018-"));
  const port = String(56000 + Math.floor(Math.random() * 1000));
  const run = (cmd: string, args: string[], env?: NodeJS.ProcessEnv) => {
    const result = spawnSync(cmd, args, {
      encoding: "utf8",
      env: { ...process.env, ...env },
    });
    if (result.status !== 0) {
      throw new Error(
        `${cmd} ${args.join(" ")} failed:\n${result.stdout}\n${result.stderr}`
      );
    }
    return result;
  };

  try {
    run(initdb, ["-D", dataDir, "-U", "postgres", "--auth=trust", "-A", "trust"]);
    run(pgCtl, [
      "-D",
      dataDir,
      "-o",
      `-p ${port} -c listen_addresses=127.0.0.1`,
      "-l",
      path.join(dataDir, "pg.log"),
      "start",
    ]);

    // Wait briefly for readiness
    for (let i = 0; i < 40; i++) {
      const ready = spawnSync(
        "pg_isready",
        ["-h", "127.0.0.1", "-p", port, "-U", "postgres"],
        { encoding: "utf8" }
      );
      if (ready.status === 0) break;
      spawnSync("sleep", ["0.1"]);
    }

    const sql = (statement: string) =>
      run(psql, [
        "-h",
        "127.0.0.1",
        "-p",
        port,
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        statement,
      ]);

    // Minimal auth stub + profiles schema approximating production
    sql(`CREATE SCHEMA IF NOT EXISTS auth;`);
    sql(`
      CREATE TABLE auth.users (
        id uuid PRIMARY KEY,
        email text,
        raw_user_meta_data jsonb DEFAULT '{}'::jsonb
      );
    `);
    sql(`
      CREATE TABLE public.profiles (
        id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
        full_name text,
        email text,
        role text NOT NULL DEFAULT 'committee',
        avatar_url text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    sql(`CREATE ROLE anon NOLOGIN;`);
    sql(`CREATE ROLE authenticated NOLOGIN;`);
    sql(`CREATE ROLE authenticator NOLOGIN;`);
    // auth.uid() stub used by RLS policies in tests
    sql(`
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE OR REPLACE FUNCTION auth.uid()
      RETURNS uuid
      LANGUAGE sql
      STABLE
      AS $fn$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $fn$;
    `);

    // Apply migration 018 body
    const migration = readMigration();
    run(psql, [
      "-h",
      "127.0.0.1",
      "-p",
      port,
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      migration,
    ]);

    // Role constraint
    sql(`
      INSERT INTO auth.users (id, email) VALUES
        ('11111111-1111-4111-8111-111111111111', 'a@example.test');
    `);
    sql(`
      INSERT INTO public.profiles (id, email, full_name, role)
      VALUES ('11111111-1111-4111-8111-111111111111', 'a@example.test', 'A', 'committee');
    `);
    sql(`
      INSERT INTO auth.users (id, email) VALUES
        ('22222222-2222-4222-8222-222222222222', 'b@example.test');
    `);
    sql(`
      INSERT INTO public.profiles (id, email, role)
      VALUES ('22222222-2222-4222-8222-222222222222', 'b@example.test', 'chair');
    `);
    sql(`
      INSERT INTO auth.users (id, email) VALUES
        ('33333333-3333-4333-8333-333333333333', 'c@example.test');
    `);
    sql(`
      INSERT INTO public.profiles (id, email, role)
      VALUES ('33333333-3333-4333-8333-333333333333', 'c@example.test', 'admin');
    `);

    const invalid = spawnSync(
      psql,
      [
        "-h",
        "127.0.0.1",
        "-p",
        port,
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        `
          INSERT INTO auth.users (id, email) VALUES
            ('44444444-4444-4444-8444-444444444444', 'd@example.test');
          INSERT INTO public.profiles (id, email, role)
          VALUES ('44444444-4444-4444-8444-444444444444', 'd@example.test', 'superuser');
        `,
      ],
      { encoding: "utf8" }
    );
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stderr + invalid.stdout, /profiles_role_check|check constraint/i);

    // Privilege matrix
    const priv = run(psql, [
      "-h",
      "127.0.0.1",
      "-p",
      port,
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-t",
      "-A",
      "-c",
      `
        SELECT
          has_table_privilege('anon', 'public.profiles', 'SELECT')::text || ',' ||
          has_table_privilege('anon', 'public.profiles', 'INSERT')::text || ',' ||
          has_table_privilege('anon', 'public.profiles', 'UPDATE')::text || ',' ||
          has_table_privilege('anon', 'public.profiles', 'DELETE')::text || ',' ||
          has_table_privilege('authenticated', 'public.profiles', 'SELECT')::text || ',' ||
          has_table_privilege('authenticated', 'public.profiles', 'INSERT')::text || ',' ||
          has_table_privilege('authenticated', 'public.profiles', 'UPDATE')::text || ',' ||
          has_table_privilege('authenticated', 'public.profiles', 'DELETE')::text;
      `,
    ]);
    assert.equal(priv.stdout.trim(), "false,false,false,false,true,false,false,false");

    // Signup trigger with hardened search_path
    sql(`
      CREATE TRIGGER on_auth_user_created
        AFTER INSERT ON auth.users
        FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
    `);
    const cfg = run(psql, [
      "-h",
      "127.0.0.1",
      "-p",
      port,
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-t",
      "-A",
      "-c",
      `
        SELECT coalesce(array_to_string(proconfig, ','), '')
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'handle_new_user';
      `,
    ]);
    assert.match(cfg.stdout, /search_path=/);

    sql(`
      INSERT INTO auth.users (id, email, raw_user_meta_data)
      VALUES (
        '55555555-5555-4555-8555-555555555555',
        'trigger@example.test',
        '{"full_name":"Trigger User"}'::jsonb
      );
    `);
    const triggered = run(psql, [
      "-h",
      "127.0.0.1",
      "-p",
      port,
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-t",
      "-A",
      "-c",
      `
        SELECT role || '|' || coalesce(full_name,'') || '|' || coalesce(email,'')
        FROM public.profiles
        WHERE id = '55555555-5555-4555-8555-555555555555';
      `,
    ]);
    assert.equal(
      triggered.stdout.trim(),
      "committee|Trigger User|trigger@example.test"
    );

    // Authenticated cannot insert/update/delete; can select own only
    const queryAsUser = (sub: string, statement: string) =>
      run(psql, [
        "-h",
        "127.0.0.1",
        "-p",
        port,
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-t",
        "-A",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        `
          BEGIN;
          SELECT set_config('request.jwt.claim.sub', '${sub}', true);
          SET LOCAL ROLE authenticated;
          ${statement}
          ROLLBACK;
        `,
      ]);

    const ownCount = queryAsUser(
      "11111111-1111-4111-8111-111111111111",
      "SELECT count(*)::text FROM public.profiles;"
    );
    const ownLines = ownCount.stdout
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => /^\d+$/.test(l));
    assert.equal(ownLines.at(-1), "1");

    const otherCount = queryAsUser(
      "11111111-1111-4111-8111-111111111111",
      "SELECT count(*)::text FROM public.profiles WHERE id = '22222222-2222-4222-8222-222222222222';"
    );
    const otherLines = otherCount.stdout
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => /^\d+$/.test(l));
    assert.equal(otherLines.at(-1), "0");

    const insertDenied = spawnSync(
      psql,
      [
        "-h",
        "127.0.0.1",
        "-p",
        port,
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        `
          BEGIN;
          SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
          SET LOCAL ROLE authenticated;
          INSERT INTO public.profiles (id, email, full_name)
          VALUES ('11111111-1111-4111-8111-111111111111', 'spoof@example.test', 'Nope');
          ROLLBACK;
        `,
      ],
      { encoding: "utf8" }
    );
    assert.notEqual(insertDenied.status, 0);

    const updateRoleDenied = spawnSync(
      psql,
      [
        "-h",
        "127.0.0.1",
        "-p",
        port,
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        `
          BEGIN;
          SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
          SET LOCAL ROLE authenticated;
          UPDATE public.profiles SET role = 'admin'
          WHERE id = '11111111-1111-4111-8111-111111111111';
          ROLLBACK;
        `,
      ],
      { encoding: "utf8" }
    );
    assert.notEqual(updateRoleDenied.status, 0);

    const updateEmailDenied = spawnSync(
      psql,
      [
        "-h",
        "127.0.0.1",
        "-p",
        port,
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        `
          BEGIN;
          SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
          SET LOCAL ROLE authenticated;
          UPDATE public.profiles SET email = 'spoofed@example.test'
          WHERE id = '11111111-1111-4111-8111-111111111111';
          ROLLBACK;
        `,
      ],
      { encoding: "utf8" }
    );
    assert.notEqual(updateEmailDenied.status, 0);

    const deleteDenied = spawnSync(
      psql,
      [
        "-h",
        "127.0.0.1",
        "-p",
        port,
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        `
          BEGIN;
          SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
          SET LOCAL ROLE authenticated;
          DELETE FROM public.profiles
          WHERE id = '11111111-1111-4111-8111-111111111111';
          ROLLBACK;
        `,
      ],
      { encoding: "utf8" }
    );
    assert.notEqual(deleteDenied.status, 0);

    // Trusted owner insert remains possible (bypass signup trigger for this proof).
    sql(`ALTER TABLE auth.users DISABLE TRIGGER on_auth_user_created;`);
    sql(`
      INSERT INTO auth.users (id, email) VALUES
        ('66666666-6666-4666-8666-666666666666', 'trusted@example.test');
      INSERT INTO public.profiles (id, email, role)
      VALUES ('66666666-6666-4666-8666-666666666666', 'trusted@example.test', 'chair');
    `);
    sql(`ALTER TABLE auth.users ENABLE TRIGGER on_auth_user_created;`);
    const trusted = run(psql, [
      "-h",
      "127.0.0.1",
      "-p",
      port,
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-t",
      "-A",
      "-c",
      `SELECT role FROM public.profiles WHERE id = '66666666-6666-4666-8666-666666666666';`,
    ]);
    assert.equal(trusted.stdout.trim(), "chair");
  } finally {
    spawnSync(pgCtl, ["-D", dataDir, "stop", "-m", "fast"], {
      encoding: "utf8",
    });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
