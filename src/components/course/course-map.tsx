"use client";

import { useEffect, useRef, useState } from "react";
import {
  ensureGoogleMapsOptions,
  loadGoogleMapsLibrary,
} from "@/lib/course/google-maps-loader";
import type { Hole4CameraConfigured } from "@/lib/course/hole-4-camera";
import styles from "./course-workspace.module.css";

export type EffectiveCameraValues = {
  lat: number;
  lng: number;
  zoom: number;
  heading: number;
  tilt: number;
};

type CourseMapProps = {
  apiKey: string;
  camera: Hole4CameraConfigured;
  onEffectiveCamera?: (values: EffectiveCameraValues) => void;
  className?: string;
};

type MapRuntimeState =
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "error"; message: string };

function readEffectiveCamera(map: google.maps.Map): EffectiveCameraValues {
  const center = map.getCenter();
  return {
    lat: center?.lat() ?? 0,
    lng: center?.lng() ?? 0,
    zoom: map.getZoom() ?? 0,
    heading: map.getHeading() ?? 0,
    tilt: map.getTilt() ?? 0,
  };
}

export function CourseMap({
  apiKey,
  camera,
  onEffectiveCamera,
  className,
}: CourseMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const listenersRef = useRef<google.maps.MapsEventListener[]>([]);
  const onEffectiveCameraRef = useRef(onEffectiveCamera);
  const [runtime, setRuntime] = useState<MapRuntimeState>({ kind: "loading" });

  useEffect(() => {
    onEffectiveCameraRef.current = onEffectiveCamera;
  }, [onEffectiveCamera]);

  useEffect(() => {
    let cancelled = false;
    const centerLat = camera.center.lat;
    const centerLng = camera.center.lng;
    const zoom = camera.zoom;
    const heading = camera.heading;
    const tilt = camera.tilt;

    async function mountMap() {
      if (!containerRef.current) return;
      setRuntime({ kind: "loading" });
      try {
        ensureGoogleMapsOptions(apiKey);
        const maps = await loadGoogleMapsLibrary();
        if (cancelled || !containerRef.current) return;

        if (!mapRef.current) {
          mapRef.current = new maps.Map(containerRef.current, {
            center: { lat: centerLat, lng: centerLng },
            zoom,
            mapTypeId: "hybrid",
            disableDefaultUI: false,
            mapTypeControl: true,
            fullscreenControl: false,
            streetViewControl: false,
            rotateControl: true,
            gestureHandling: "greedy",
            heading: heading ?? undefined,
            tilt: tilt ?? undefined,
          });
        } else {
          mapRef.current.setOptions({
            center: { lat: centerLat, lng: centerLng },
            zoom,
            mapTypeId: "hybrid",
            heading: heading ?? undefined,
            tilt: tilt ?? undefined,
          });
        }

        for (const listener of listenersRef.current) {
          listener.remove();
        }
        listenersRef.current = [];

        const emit = () => {
          if (!mapRef.current) return;
          onEffectiveCameraRef.current?.(readEffectiveCamera(mapRef.current));
        };

        listenersRef.current = [
          mapRef.current.addListener("idle", emit),
          mapRef.current.addListener("center_changed", emit),
          mapRef.current.addListener("zoom_changed", emit),
          mapRef.current.addListener("heading_changed", emit),
          mapRef.current.addListener("tilt_changed", emit),
        ];

        emit();
        if (!cancelled) setRuntime({ kind: "ready" });
      } catch (error) {
        if (cancelled) return;
        const message =
          error instanceof Error ? error.message : "Map failed to load.";
        setRuntime({ kind: "error", message });
      }
    }

    void mountMap();

    return () => {
      cancelled = true;
      for (const listener of listenersRef.current) {
        listener.remove();
      }
      listenersRef.current = [];
    };
  }, [
    apiKey,
    camera.center.lat,
    camera.center.lng,
    camera.zoom,
    camera.heading,
    camera.tilt,
  ]);

  return (
    <div
      className={className}
      style={{ position: "relative", height: "100%", minHeight: 220 }}
    >
      <div
        ref={containerRef}
        style={{ position: "absolute", inset: 0 }}
        aria-label="Hole 4 satellite map"
      />
      {runtime.kind === "loading" ? (
        <div
          className={styles.mapFallback}
          style={{ position: "absolute", inset: 0 }}
        >
          <p className={styles.mapFallbackTitle}>Loading map…</p>
          <p className={styles.mapFallbackBody}>
            Satellite imagery is loading. Recommendations remain available in the
            inspector.
          </p>
        </div>
      ) : null}
      {runtime.kind === "error" ? (
        <div
          className={styles.mapFallback}
          style={{ position: "absolute", inset: 0 }}
        >
          <p className={styles.mapFallbackTitle}>Map unavailable</p>
          <p className={styles.mapFallbackBody}>{runtime.message}</p>
        </div>
      ) : null}
    </div>
  );
}

export function CourseMapMissingKeyFallback() {
  return (
    <div className={styles.mapFallback} role="status">
      <p className={styles.mapFallbackTitle}>Map key not configured</p>
      <p className={styles.mapFallbackBody}>
        Set <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> to enable the Hole 4
        satellite map. The recommendation inspector stays fully usable without the
        map.
      </p>
    </div>
  );
}

export function CourseMapMissingCameraFallback() {
  return (
    <div className={styles.mapFallback} role="status">
      <p className={styles.mapFallbackTitle}>Map camera needs calibration</p>
      <p className={styles.mapFallbackBody}>
        Verified Mill Creek Hole 4 coordinates are not configured yet. After
        on-site calibration, set <code>NEXT_PUBLIC_COURSE_HOLE_4_LAT</code>,{" "}
        <code>NEXT_PUBLIC_COURSE_HOLE_4_LNG</code>, and{" "}
        <code>NEXT_PUBLIC_COURSE_HOLE_4_ZOOM</code>. Optional heading and tilt may
        also be provided. Recommendations remain fully available without the map.
      </p>
    </div>
  );
}
