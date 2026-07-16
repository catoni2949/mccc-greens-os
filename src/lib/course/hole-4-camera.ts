/**
 * Hole 4 map camera configuration.
 *
 * Verified Mill Creek coordinates are not present in the repository.
 * Optional public env values may configure the camera after on-site calibration.
 * Never invent coordinates; prefer the unconfigured state until values are verified.
 */

export type Hole4CameraCenter = {
  lat: number;
  lng: number;
};

export type Hole4CameraConfigured = {
  status: "configured";
  center: Hole4CameraCenter;
  zoom: number;
  /** Requested heading; effective value may differ after the map loads. */
  heading: number | null;
  /** Requested tilt; effective value may differ after the map loads. */
  tilt: number | null;
};

export type Hole4CameraUnconfigured = {
  status: "unconfigured";
  reason: "verified_coordinates_unavailable";
};

export type Hole4Camera = Hole4CameraConfigured | Hole4CameraUnconfigured;

export type Hole4CameraEnv = {
  lat?: string | null;
  lng?: string | null;
  zoom?: string | null;
  heading?: string | null;
  tilt?: string | null;
};

function parseFiniteNumber(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/**
 * Resolve Hole 4 camera from optional env-style strings.
 * Requires lat, lng, and zoom. Heading/tilt are optional.
 */
export function resolveHole4CameraFromEnv(env: Hole4CameraEnv): Hole4Camera {
  const lat = parseFiniteNumber(env.lat);
  const lng = parseFiniteNumber(env.lng);
  const zoom = parseFiniteNumber(env.zoom);
  if (lat == null || lng == null || zoom == null) {
    return {
      status: "unconfigured",
      reason: "verified_coordinates_unavailable",
    };
  }
  return {
    status: "configured",
    center: { lat, lng },
    zoom,
    heading: parseFiniteNumber(env.heading),
    tilt: parseFiniteNumber(env.tilt),
  };
}

/** Server/client-safe resolver using NEXT_PUBLIC_* calibration vars. */
export function getHole4Camera(): Hole4Camera {
  return resolveHole4CameraFromEnv({
    lat: process.env.NEXT_PUBLIC_COURSE_HOLE_4_LAT,
    lng: process.env.NEXT_PUBLIC_COURSE_HOLE_4_LNG,
    zoom: process.env.NEXT_PUBLIC_COURSE_HOLE_4_ZOOM,
    heading: process.env.NEXT_PUBLIC_COURSE_HOLE_4_HEADING,
    tilt: process.env.NEXT_PUBLIC_COURSE_HOLE_4_TILT,
  });
}

export function getGoogleMapsApiKey(): string | null {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
  return key ? key : null;
}

export type CourseMapBootstrap =
  | { status: "missing_key" }
  | { status: "missing_camera" }
  | {
      status: "ready";
      apiKey: string;
      camera: Hole4CameraConfigured;
    };

export function resolveCourseMapBootstrap(input: {
  apiKey: string | null;
  camera: Hole4Camera;
}): CourseMapBootstrap {
  if (!input.apiKey) return { status: "missing_key" };
  if (input.camera.status !== "configured") return { status: "missing_camera" };
  return {
    status: "ready",
    apiKey: input.apiKey,
    camera: input.camera,
  };
}
