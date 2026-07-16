import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getHole4Camera,
  resolveCourseMapBootstrap,
  resolveHole4CameraFromEnv,
} from "./hole-4-camera";

test("getHole4Camera does not invent coordinates from empty env", () => {
  const camera = getHole4Camera();
  // In CI/local without calibration env, camera must be unconfigured.
  if (
    !process.env.NEXT_PUBLIC_COURSE_HOLE_4_LAT ||
    !process.env.NEXT_PUBLIC_COURSE_HOLE_4_LNG ||
    !process.env.NEXT_PUBLIC_COURSE_HOLE_4_ZOOM
  ) {
    assert.equal(camera.status, "unconfigured");
  }
});

test("missing-key takes precedence over missing-camera", () => {
  const result = resolveCourseMapBootstrap({
    apiKey: "",
    camera: resolveHole4CameraFromEnv({}),
  });
  assert.equal(result.status, "missing_key");
});
