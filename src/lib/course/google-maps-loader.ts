import { setOptions, importLibrary } from "@googlemaps/js-api-loader";

let optionsApplied = false;

/**
 * Apply Maps JS API options once for the module lifetime.
 * Tolerates React Strict Mode remounts without re-calling setOptions.
 * Client-only: callers must invoke from browser effects, not during SSR.
 */
export function ensureGoogleMapsOptions(apiKey: string): void {
  if (optionsApplied) return;
  if (typeof window === "undefined") {
    throw new Error("Google Maps options can only be applied in the browser.");
  }
  setOptions({
    key: apiKey,
    v: "weekly",
  });
  optionsApplied = true;
}

/** Test helper — resets the module guard. */
export function resetGoogleMapsOptionsGuardForTests(): void {
  optionsApplied = false;
}

export function isGoogleMapsOptionsApplied(): boolean {
  return optionsApplied;
}

export async function loadGoogleMapsLibrary(): Promise<google.maps.MapsLibrary> {
  return importLibrary("maps");
}
