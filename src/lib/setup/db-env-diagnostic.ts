/** Server-only Postgres env checks for Admin → Setup (no secrets logged). */

export const SETUP_DB_ENV_PRIMARY = "SUPABASE_DB_URL" as const;

/** Also reported in diagnostics; not used for connections unless documented otherwise. */
export const SETUP_DB_ENV_ALTERNATES = [
  "POSTGRES_URL",
  "POSTGRES_PRISMA_URL",
  "DATABASE_URL",
] as const;

export type SetupDbEnvDiagnostic = {
  expectedVariable: typeof SETUP_DB_ENV_PRIMARY;
  variables: { name: string; present: boolean }[];
  connectionUrlParse: "ok" | "failed" | "not_configured";
  parseHint: string | null;
  /** Human-readable block for Setup UI (no credentials). */
  summaryLines: string[];
};

function envPresent(name: string): boolean {
  const v = process.env[name];
  return typeof v === "string" && v.trim().length > 0;
}

export function getRawSetupDbUrl(): string | null {
  const primary = process.env[SETUP_DB_ENV_PRIMARY]?.trim();
  if (primary) return primary;
  return null;
}

export function tryParseDatabaseUrl(raw: string): {
  ok: boolean;
  hint: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, hint: "value is empty after trim" };
  }
  if (/^["']/.test(trimmed)) {
    return {
      ok: false,
      hint: "value appears to include wrapping quotes — remove quotes in .env.local",
    };
  }
  if (!/^postgres(ql)?:\/\//i.test(trimmed)) {
    return {
      ok: false,
      hint: 'must start with postgresql:// or postgres:// (Supabase → Database → URI)',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname) {
      return { ok: false, hint: "hostname missing in connection URI" };
    }
    return { ok: true, hint: null };
  } catch {
    return {
      ok: false,
      hint: "URL parse failed — check special characters in password are percent-encoded",
    };
  }
}

export function getSetupDbEnvDiagnostic(): SetupDbEnvDiagnostic {
  const allNames = [SETUP_DB_ENV_PRIMARY, ...SETUP_DB_ENV_ALTERNATES];
  const variables = allNames.map((name) => ({
    name,
    present: envPresent(name),
  }));

  const raw = getRawSetupDbUrl();
  if (!raw) {
    const summaryLines = [
      ...variables.map((v) => `${v.name}: ${v.present ? "present" : "missing"}`),
      "connection URL parse: not_configured",
      `Set ${SETUP_DB_ENV_PRIMARY} in .env.local (server-only Postgres URI), then restart the dev server.`,
    ];
    return {
      expectedVariable: SETUP_DB_ENV_PRIMARY,
      variables,
      connectionUrlParse: "not_configured",
      parseHint: null,
      summaryLines,
    };
  }

  const parse = tryParseDatabaseUrl(raw);
  const summaryLines = [
    ...variables.map((v) => `${v.name}: ${v.present ? "present" : "missing"}`),
    `connection URL parse: ${parse.ok ? "ok" : "failed"}`,
    ...(parse.hint ? [`hint: ${parse.hint}`] : []),
  ];

  return {
    expectedVariable: SETUP_DB_ENV_PRIMARY,
    variables,
    connectionUrlParse: parse.ok ? "ok" : "failed",
    parseHint: parse.hint,
    summaryLines,
  };
}

export function formatSetupDbEnvDiagnosticLog(
  diagnostic: SetupDbEnvDiagnostic
): string {
  return diagnostic.summaryLines.join("\n");
}

/** User-facing error when postgres() would throw "Invalid URL". */
export function setupDbConnectionErrorMessage(
  diagnostic?: SetupDbEnvDiagnostic
): string {
  const d = diagnostic ?? getSetupDbEnvDiagnostic();
  if (d.connectionUrlParse === "not_configured") {
    return `${SETUP_DB_ENV_PRIMARY} is not set. Add the Supabase Database URI to .env.local and restart the app.`;
  }
  if (d.connectionUrlParse === "failed") {
    return `${SETUP_DB_ENV_PRIMARY} is set but invalid (${d.parseHint ?? "malformed URI"}). Use Supabase → Project Settings → Database → Connection string → URI (postgresql://…).`;
  }
  return `${SETUP_DB_ENV_PRIMARY} looks valid; connection failed for another reason.`;
}

export function isInvalidUrlConnectionError(message: string): boolean {
  return /invalid url/i.test(message);
}

/** Temporary deploy diagnostics — no password or full URL. */
export type SupabaseDbUrlRuntimeProbe = {
  supabaseDbUrlPresent: boolean;
  supabaseDbUrlLength: number;
  supabaseDbUrlStartsWithPostgres: boolean;
  supabaseDbUrlStartsWithPostgresql: boolean;
  parseSucceeded: boolean;
  parseError: string | null;
  hostname: string | null;
  port: string | null;
};

/**
 * Reports what the server process actually reads for SUPABASE_DB_URL.
 * Uses `new URL(...)` on the trimmed value (same as Node URL parsing).
 */
/** Temporary: full sanitized breakdown for /api/admin/setup/db-debug */
export type SupabaseDbUrlDebugBreakdown = {
  rawLength: number;
  startsWithPostgresql: boolean;
  username: string | null;
  passwordLength: number | null;
  hostname: string | null;
  port: string | null;
  pathname: string | null;
  parseSucceeded: boolean;
  parseError: string | null;
  first30Characters: string | null;
  last30Characters: string | null;
  containsSpace: boolean | null;
  containsAt: boolean | null;
  containsHash: boolean | null;
  containsPercent: boolean | null;
  containsAmpersand: boolean | null;
  containsPlus: boolean | null;
  containsQuestion: boolean | null;
  containsEquals: boolean | null;
  containsColon: boolean | null;
};

function stringPresenceFlags(s: string) {
  return {
    containsSpace: /\s/.test(s),
    containsAt: s.includes("@"),
    containsHash: s.includes("#"),
    containsPercent: s.includes("%"),
    containsAmpersand: s.includes("&"),
    containsPlus: s.includes("+"),
    containsQuestion: s.includes("?"),
    containsEquals: s.includes("="),
    containsColon: s.includes(":"),
  };
}

function sliceEnds(s: string) {
  return {
    first30Characters: s.length ? s.slice(0, 30) : "",
    last30Characters: s.length ? s.slice(-30) : "",
  };
}

/**
 * Uses `new URL(process.env.SUPABASE_DB_URL)` exactly (no trim) for parse attempt.
 */
export function getSupabaseDbUrlDebugBreakdown(): SupabaseDbUrlDebugBreakdown {
  const raw = process.env.SUPABASE_DB_URL;
  const rawString = typeof raw === "string" ? raw : "";
  const rawLength = rawString.length;
  const startsWithPostgresql = rawString.startsWith("postgresql://");

  const emptyFailure: SupabaseDbUrlDebugBreakdown = {
    rawLength,
    startsWithPostgresql,
    username: null,
    passwordLength: null,
    hostname: null,
    port: null,
    pathname: null,
    parseSucceeded: false,
    parseError: raw === undefined ? "SUPABASE_DB_URL is undefined" : "empty string",
    first30Characters: null,
    last30Characters: null,
    containsSpace: null,
    containsAt: null,
    containsHash: null,
    containsPercent: null,
    containsAmpersand: null,
    containsPlus: null,
    containsQuestion: null,
    containsEquals: null,
    containsColon: null,
  };

  if (raw === undefined || rawString.length === 0) {
    return emptyFailure;
  }

  try {
    const parsed = new URL(raw);
    return {
      rawLength,
      startsWithPostgresql,
      username: parsed.username || null,
      passwordLength: parsed.password ? parsed.password.length : 0,
      hostname: parsed.hostname || null,
      port: parsed.port || null,
      pathname: parsed.pathname || null,
      parseSucceeded: true,
      parseError: null,
      first30Characters: null,
      last30Characters: null,
      containsSpace: null,
      containsAt: null,
      containsHash: null,
      containsPercent: null,
      containsAmpersand: null,
      containsPlus: null,
      containsQuestion: null,
      containsEquals: null,
      containsColon: null,
    };
  } catch (e) {
    const parseError = e instanceof Error ? e.message : String(e);
    const ends = sliceEnds(rawString);
    const flags = stringPresenceFlags(rawString);
    return {
      rawLength,
      startsWithPostgresql,
      username: null,
      passwordLength: null,
      hostname: null,
      port: null,
      pathname: null,
      parseSucceeded: false,
      parseError,
      first30Characters: ends.first30Characters,
      last30Characters: ends.last30Characters,
      ...flags,
    };
  }
}

export function getSupabaseDbUrlRuntimeProbe(): SupabaseDbUrlRuntimeProbe {
  const raw = process.env.SUPABASE_DB_URL;
  const present = typeof raw === "string" && raw.length > 0;
  const trimmed = typeof raw === "string" ? raw.trim() : "";

  const base: SupabaseDbUrlRuntimeProbe = {
    supabaseDbUrlPresent: present,
    supabaseDbUrlLength: trimmed.length,
    supabaseDbUrlStartsWithPostgres: trimmed.startsWith("postgres://"),
    supabaseDbUrlStartsWithPostgresql: trimmed.startsWith("postgresql://"),
    parseSucceeded: false,
    parseError: null,
    hostname: null,
    port: null,
  };

  if (!trimmed) {
    return {
      ...base,
      parseError: present ? "empty after trim" : "SUPABASE_DB_URL unset",
    };
  }

  try {
    const parsed = new URL(trimmed);
    return {
      ...base,
      parseSucceeded: true,
      parseError: null,
      hostname: parsed.hostname || null,
      port: parsed.port || null,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return {
      ...base,
      parseSucceeded: false,
      parseError: message,
    };
  }
}
