import postgres from "postgres";
import {
  getRawSetupDbUrl,
  getSetupDbEnvDiagnostic,
  formatSetupDbEnvDiagnosticLog,
  isInvalidUrlConnectionError,
  setupDbConnectionErrorMessage,
  SETUP_DB_ENV_PRIMARY,
} from "@/lib/setup/db-env-diagnostic";

export function getSetupDbUrl(): string | null {
  return getRawSetupDbUrl();
}

function assertSetupDbUrlParseable(): void {
  const diagnostic = getSetupDbEnvDiagnostic();
  if (diagnostic.connectionUrlParse !== "ok") {
    console.info(
      "[setup/db] connection env diagnostic:\n" +
        formatSetupDbEnvDiagnosticLog(diagnostic)
    );
    throw new Error(setupDbConnectionErrorMessage(diagnostic));
  }
}

/** Shorter timeout for read-only setup status probes (avoids hanging the setup page). */
export function createSetupSql(options?: { statusProbe?: boolean }) {
  const url = getSetupDbUrl();
  if (!url) {
    const diagnostic = getSetupDbEnvDiagnostic();
    console.info(
      "[setup/db] connection env diagnostic:\n" +
        formatSetupDbEnvDiagnosticLog(diagnostic)
    );
    throw new Error(
      `${SETUP_DB_ENV_PRIMARY} is not configured. Add it to .env.local (server-only Postgres URI).`
    );
  }

  assertSetupDbUrlParseable();

  try {
    return postgres(url, {
      max: 1,
      idle_timeout: 10,
      connect_timeout: options?.statusProbe ? 8 : 30,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const diagnostic = getSetupDbEnvDiagnostic();
    console.info(
      "[setup/db] connection env diagnostic:\n" +
        formatSetupDbEnvDiagnosticLog(diagnostic)
    );
    if (isInvalidUrlConnectionError(message)) {
      throw new Error(setupDbConnectionErrorMessage(diagnostic));
    }
    throw e;
  }
}
