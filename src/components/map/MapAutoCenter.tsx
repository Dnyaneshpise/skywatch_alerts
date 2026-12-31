"use client";

import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

type MapAutoCenterProps = {
  center: [number, number];
  zoom?: number;
  enabled?: boolean;
};

// Only re-center when the user actually moved more than this far. This avoids
// the map drifting/animating on small GPS corrections that arrive with each
// periodic location refresh.
const MIN_MOVE_METERS = 25;

function metersBetween(
  a: [number, number],
  b: [number, number],
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusMeters = 6371000;

  const dLat = toRadians(b[0] - a[0]);
  const dLon = toRadians(b[1] - a[1]);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);

  const haversine =
    sinLat * sinLat +
    Math.cos(toRadians(a[0])) *
      Math.cos(toRadians(b[0])) *
      sinLon *
      sinLon;

  return 2 * earthRadiusMeters * Math.asin(Math.sqrt(haversine));
}

export default function MapAutoCenter({ center, zoom = 12, enabled = true }: MapAutoCenterProps) {
  const map = useMap();
  const previousCenter = useRef<[number, number] | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const previous = previousCenter.current;
    previousCenter.current = center;

    if (previous) {
      // Skip tiny corrections (sub-movement GPS noise) once already centered.
      if (metersBetween(previous, center) < MIN_MOVE_METERS) {
        return;
      }
    }

    map.setView(center, zoom, { animate: true });
  }, [center, enabled, map, zoom]);

  return null;
}
