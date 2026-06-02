"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type DbEnvDiagnostic = {
  expectedVariable: string;
  variables: { name: string; present: boolean }[];
  connectionUrlParse: "ok" | "failed" | "not_configured";
  parseHint: string | null;
  summaryLines: string[];
};

type SupabaseDbUrlProbe = {
  supabaseDbUrlPresent: boolean;
  supabaseDbUrlLength: number;
  supabaseDbUrlStartsWithPostgres: boolean;
  supabaseDbUrlStartsWithPostgresql: boolean;
  parseSucceeded: boolean;
  parseError: string | null;
  hostname: string | null;
  port: string | null;
};

type CommitteeSchemaStatus = {
  tableExists: boolean;
  memberTypeColumn: boolean;
  memberTypeCheck: boolean;
  statusCheck: boolean;
  readyForRosterSeed: boolean;
  migration013Recorded: boolean;
};

type SetupStatus = {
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
  dbEnvDiagnostic: DbEnvDiagnostic | null;
  supabaseDbUrlProbe: SupabaseDbUrlProbe | null;
  committeeSchema: CommitteeSchemaStatus | null;
};

const FALLBACK_STATUS: SetupStatus = {
  appVersion: "unknown",
  dbUrlConfigured: false,
  openaiConfigured: false,
  migrations: [],
  pendingMigrationCount: 0,
  seeds: [],
  tableChecks: {},
  allTablesPresent: false,
  storageOk: false,
  lastSynthesisAt: null,
  error: "Could not load setup status",
  dbEnvDiagnostic: null,
  supabaseDbUrlProbe: null,
  committeeSchema: null,
};

function normalizeStatus(data: unknown): SetupStatus {
  if (!data || typeof data !== "object") return FALLBACK_STATUS;
  const d = data as Record<string, unknown>;
  return {
    appVersion: typeof d.appVersion === "string" ? d.appVersion : "unknown",
    dbUrlConfigured: Boolean(d.dbUrlConfigured),
    openaiConfigured: Boolean(d.openaiConfigured),
    migrations: Array.isArray(d.migrations) ? (d.migrations as SetupStatus["migrations"]) : [],
    pendingMigrationCount:
      typeof d.pendingMigrationCount === "number" ? d.pendingMigrationCount : 0,
    seeds: Array.isArray(d.seeds) ? (d.seeds as SetupStatus["seeds"]) : [],
    tableChecks:
      d.tableChecks && typeof d.tableChecks === "object"
        ? (d.tableChecks as Record<string, boolean>)
        : {},
    allTablesPresent: Boolean(d.allTablesPresent),
    storageOk: Boolean(d.storageOk),
    lastSynthesisAt:
      typeof d.lastSynthesisAt === "string" ? d.lastSynthesisAt : null,
    error: typeof d.error === "string" ? d.error : null,
    dbEnvDiagnostic:
      d.dbEnvDiagnostic && typeof d.dbEnvDiagnostic === "object"
        ? (d.dbEnvDiagnostic as DbEnvDiagnostic)
        : null,
    supabaseDbUrlProbe:
      d.supabaseDbUrlProbe && typeof d.supabaseDbUrlProbe === "object"
        ? (d.supabaseDbUrlProbe as SupabaseDbUrlProbe)
        : null,
    committeeSchema:
      d.committeeSchema && typeof d.committeeSchema === "object"
        ? (d.committeeSchema as CommitteeSchemaStatus)
        : null,
  };
}

export function SetupCenterClient() {
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 25000);
      const res = await fetch("/api/admin/setup/status", {
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      let data: unknown = null;
      try {
        data = await res.json();
      } catch {
        setLoadError("Setup status returned invalid JSON");
        setStatus({ ...FALLBACK_STATUS, error: "Invalid response from server" });
        return;
      }
      const normalized = normalizeStatus(data);
      setStatus(normalized);
      if (!res.ok) {
        const msg =
          normalized.error ??
          (typeof (data as { error?: string }).error === "string"
            ? (data as { error: string }).error
            : `HTTP ${res.status}`);
        setLoadError(msg);
        if (res.status !== 403) toast.error(msg);
      } else if (normalized.error) {
        setLoadError(normalized.error);
      }
    } catch (e) {
      const msg =
        e instanceof Error && e.name === "AbortError"
          ? "Setup status timed out — check SUPABASE_DB_URL or try again"
          : e instanceof Error
            ? e.message
            : "Failed to load setup status";
      setLoadError(msg);
      setStatus({ ...FALLBACK_STATUS, error: msg });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function action(
    key: string,
    url: string,
    options?: RequestInit,
    successMsg?: string
  ) {
    setBusy(key);
    try {
      const res = await fetch(url, options);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? data.message ?? "Action failed");
        return;
      }
      if (key === "mark-migrations" && typeof data.insertedCount === "number") {
        toast.success(
          successMsg ??
            `Recorded ${data.insertedCount} migration(s) as applied`
        );
      } else {
        toast.success(successMsg ?? "Done");
      }
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading setup status…</p>;
  }

  const s = status ?? FALLBACK_STATUS;

  return (
    <div className="space-y-8 max-w-3xl">
      {(loadError || s.error) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-medium">Setup status notice</p>
          <p className="mt-1">{loadError ?? s.error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => load()}
          >
            Retry
          </Button>
        </div>
      )}

      {s.supabaseDbUrlProbe && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
          <p className="font-medium">SUPABASE_DB_URL runtime probe</p>
          <p className="mt-1 text-xs text-slate-500">
            Temporary deploy diagnostic — no password or full URL returned.
          </p>
          <ul className="mt-3 space-y-1 font-mono text-xs">
            <li>
              supabaseDbUrlPresent:{" "}
              {String(s.supabaseDbUrlProbe.supabaseDbUrlPresent)}
            </li>
            <li>
              supabaseDbUrlLength: {s.supabaseDbUrlProbe.supabaseDbUrlLength}
            </li>
            <li>
              supabaseDbUrlStartsWithPostgres:{" "}
              {String(s.supabaseDbUrlProbe.supabaseDbUrlStartsWithPostgres)}
            </li>
            <li>
              supabaseDbUrlStartsWithPostgresql:{" "}
              {String(s.supabaseDbUrlProbe.supabaseDbUrlStartsWithPostgresql)}
            </li>
            <li>
              parseSucceeded: {String(s.supabaseDbUrlProbe.parseSucceeded)}
            </li>
            <li>
              parseError:{" "}
              {s.supabaseDbUrlProbe.parseError ?? "null"}
            </li>
            <li>hostname: {s.supabaseDbUrlProbe.hostname ?? "null"}</li>
            <li>port: {s.supabaseDbUrlProbe.port ?? "null"}</li>
          </ul>
        </div>
      )}

      {s.dbEnvDiagnostic &&
        s.dbEnvDiagnostic.connectionUrlParse !== "ok" && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-medium">Database connection (migrations)</p>
            <p className="mt-2">
              Expected env:{" "}
              <code className="text-xs">{s.dbEnvDiagnostic.expectedVariable}</code>
              . The <code className="text-xs">postgres</code> client only uses that
              variable (not POSTGRES_URL or DATABASE_URL unless you copy the URI
              there).
            </p>
            <pre className="mt-3 overflow-x-auto rounded-lg bg-white/80 p-3 font-mono text-xs text-slate-800">
              {s.dbEnvDiagnostic.summaryLines.join("\n")}
            </pre>
          </div>
        )}

      {!s.dbUrlConfigured && !s.dbEnvDiagnostic && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-medium">Automatic migrations are not configured.</p>
          <p className="mt-2">
            Add <code className="text-xs">SUPABASE_DB_URL</code> to your deployment
            env (server-only Postgres URI from Supabase → Database). Redeploy, then
            return here.
          </p>
        </div>
      )}

      <section className="rounded-xl border border-slate-100 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold uppercase text-slate-500">System</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-700">
          <li>App version: {s.appVersion}</li>
          <li>
            OpenAI:{" "}
            {s.openaiConfigured ? (
              <Badge className="bg-green-100 text-green-800">configured</Badge>
            ) : (
              <Badge variant="secondary">missing OPENAI_API_KEY</Badge>
            )}
          </li>
          <li>
            Storage bucket <code>mccc-greens</code>:{" "}
            {s.storageOk ? "OK" : "not found"}
          </li>
          <li>
            Last synthesis:{" "}
            {s.lastSynthesisAt
              ? new Date(s.lastSynthesisAt).toLocaleString()
              : "never"}
          </li>
          <li>
            Tables:{" "}
            {s.allTablesPresent ? (
              <span className="text-green-700">all present</span>
            ) : (
              <span className="text-amber-700">some missing — run migrations</span>
            )}
          </li>
        </ul>
      </section>

      <section className="rounded-xl border border-slate-100 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold uppercase text-slate-500">
          Migrations ({s.pendingMigrationCount} pending)
        </h2>
        <ul className="mb-4 max-h-48 overflow-auto text-xs text-slate-600">
          {s.migrations.length === 0 ? (
            <li>No migration list available (check server logs or env).</li>
          ) : (
            s.migrations.map((m) => (
              <li key={m.id}>
                {m.applied ? "✓" : "○"} {m.id}
              </li>
            ))
          )}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={
              !s.dbUrlConfigured ||
              s.dbEnvDiagnostic?.connectionUrlParse !== "ok" ||
              busy !== null
            }
            onClick={() =>
              action(
                "migrations",
                "/api/admin/setup/migrations",
                { method: "POST" },
                "Migrations applied"
              )
            }
          >
            {busy === "migrations" ? "Running…" : "Run pending migrations"}
          </Button>
          {s.allTablesPresent && s.pendingMigrationCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              disabled={
                !s.dbUrlConfigured ||
                s.dbEnvDiagnostic?.connectionUrlParse !== "ok" ||
                busy !== null
              }
              onClick={() => {
                if (
                  !confirm(
                    "Mark existing migrations applied?\n\nThis only updates app_migrations tracking. No migration SQL will run. Use when tables already exist from a manual or earlier setup."
                  )
                ) {
                  return;
                }
                action(
                  "mark-migrations",
                  "/api/admin/setup/mark-migrations-applied",
                  { method: "POST" },
                  "Migration records updated"
                );
              }}
            >
              {busy === "mark-migrations"
                ? "Updating…"
                : "Mark existing migrations applied"}
            </Button>
          ) : null}
        </div>
      </section>

      <section className="rounded-xl border border-slate-100 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold uppercase text-slate-500">Seeds</h2>
        {s.committeeSchema && !s.committeeSchema.readyForRosterSeed ? (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-medium">Committee roster schema</p>
            <p className="mt-1 text-xs">
              {s.committeeSchema.memberTypeColumn
                ? "Constraints may be missing on committee_members."
                : "Missing column member_type (migration 013 was marked applied but not run)."}
              {s.committeeSchema.migration013Recorded
                ? " app_migrations lists 013 as applied."
                : ""}
            </p>
            {s.committeeSchema.tableExists ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 border-amber-300"
                disabled={
                  !s.dbUrlConfigured ||
                  s.dbEnvDiagnostic?.connectionUrlParse !== "ok" ||
                  busy !== null
                }
                onClick={() => {
                  if (
                    !confirm(
                      "Repair committee schema?\n\nAdds member_type and status checks to committee_members only. No tables are dropped or recreated."
                    )
                  ) {
                    return;
                  }
                  action(
                    "repair-committee",
                    "/api/admin/setup/repair-committee-schema",
                    { method: "POST" },
                    "Committee schema repaired"
                  );
                }}
              >
                {busy === "repair-committee"
                  ? "Repairing…"
                  : "Repair committee schema"}
              </Button>
            ) : null}
          </div>
        ) : null}
        <ul className="mb-4 text-xs text-slate-600">
          {s.seeds.length === 0 ? (
            <li>No seed files listed.</li>
          ) : (
            s.seeds.map((seed) => (
              <li key={seed.id}>
                {seed.applied ? "✓" : "○"} {seed.id}
              </li>
            ))
          )}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={
              !s.dbUrlConfigured ||
              s.dbEnvDiagnostic?.connectionUrlParse !== "ok" ||
              busy !== null
            }
            onClick={() =>
              action(
                "seeds",
                "/api/admin/setup/seeds",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: "{}",
                },
                "Seeds applied"
              )
            }
          >
            Run governance seeds
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={
              !s.dbUrlConfigured ||
              s.dbEnvDiagnostic?.connectionUrlParse !== "ok" ||
              busy !== null
            }
            onClick={() => {
              if (!confirm("Re-run all governance seeds? (idempotent upserts)")) return;
              action(
                "seeds-force",
                "/api/admin/setup/seeds",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ force: true }),
                },
                "Seeds re-applied"
              );
            }}
          >
            Re-run seeds (confirm)
          </Button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-100 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold uppercase text-slate-500">
          Demo content
        </h2>
        <p className="mb-4 text-sm text-slate-600">
          Removes legacy demo meetings (March/April/May 2025 sample titles), fake
          committee names (Ryan Mitchell, Dwayne Carter, etc.), and related
          topics, actions, and mentions. Real roster and imported meetings are not
          affected.
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={busy !== null}
          className="border-amber-300 text-amber-950 hover:bg-amber-50"
          onClick={() => {
            if (
              !confirm(
                "Remove demo content?\n\nThis deletes only the known March Greens Committee, April Strategic Planning, and May Superintendent Sync demo meetings (exact title + date) and related records."
              )
            ) {
              return;
            }
            action(
              "cleanup-demo",
              "/api/admin/setup/cleanup-demo",
              { method: "POST" },
              "Demo content removed"
            );
          }}
        >
          {busy === "cleanup-demo" ? "Removing…" : "Remove demo content"}
        </Button>
      </section>

      <section className="rounded-xl border border-slate-100 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold uppercase text-slate-500">
          Operations
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={() =>
              action("verify", "/api/admin/setup/verify", { method: "POST" }, "Verify complete")
            }
          >
            Verify database
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!s.openaiConfigured || busy !== null}
            onClick={() =>
              action(
                "light",
                "/api/admin/setup/synthesis",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ mode: "light" }),
                },
                "Light synthesis done"
              )
            }
          >
            Run light synthesis
          </Button>
          <Button
            type="button"
            disabled={!s.openaiConfigured || busy !== null}
            className="bg-green-700 text-white hover:bg-green-800"
            onClick={() =>
              action(
                "full",
                "/api/admin/setup/synthesis",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ mode: "full" }),
                },
                "Full synthesis started"
              )
            }
          >
            Run full governance synthesis
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!s.openaiConfigured || busy !== null}
            onClick={() =>
              action(
                "doctrine",
                "/api/admin/governance/rebuild-doctrine",
                { method: "POST" },
                "Doctrine rebuild complete"
              )
            }
          >
            Rebuild doctrine (full corpus)
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={() =>
              action(
                "memory",
                "/api/admin/setup/rebuild-memory",
                { method: "POST" },
                "Operational memory rebuilt"
              )
            }
          >
            Rebuild operational memory
          </Button>
        </div>
      </section>
    </div>
  );
}
