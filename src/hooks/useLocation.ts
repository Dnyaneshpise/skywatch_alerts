import { useEffect, useState } from "react";

const DEFAULT_REFRESH_MS = 60_000;
const DEFAULT_HIGH_ACCURACY = true;

function locationErrorMessage(error: GeolocationPositionError) {
  if (error.code === error.PERMISSION_DENIED) {
    return "Location permission was denied. Enable location access in your browser settings, then reload.";
  }

  if (error.code === error.POSITION_UNAVAILABLE) {
    return "Your device could not determine a precise location right now.";
  }

  return null;
}

export type LocationSource = "high" | "standard";

export type UseLocationOptions = {
  /** How often to re-request the position (the browser may serve a cached fix). */
  refreshMs?: number;
  /** Prefer the most accurate sensors; falls back to standard accuracy. */
  highAccuracy?: boolean;
};

/**
 * Tracks the user's location and keeps correcting it over time:
 *  - an immediate fix so the map centers on the user right away,
 *  - `watchPosition` for continuous updates where the browser supports it,
 *  - a pull-based refresh loop (every minute by default) that re-requests the
 *    position, so even browsers without watchPosition keep an accurate fix.
 * High-accuracy requests that time out gracefully fall back to standard
 * accuracy instead of leaving the position stale.
 */
export default function useLocation(options: UseLocationOptions = {}) {
  const refreshMs = options.refreshMs ?? DEFAULT_REFRESH_MS;
  const highAccuracy = options.highAccuracy ?? DEFAULT_HIGH_ACCURACY;

  const [coords, setCoords] = useState<GeolocationCoordinates | null>(null);
  const [source, setSource] = useState<LocationSource | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this browser.");
      return;
    }

    let watchId: number | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let requesting = false;

    const handleSuccess = (
      position: GeolocationPosition,
      fixSource: LocationSource,
    ) => {
      setCoords(position.coords);
      setSource(fixSource);
      setUpdatedAt(Date.now());
      setError(null);
    };

    const handleError = (err: GeolocationPositionError) => {
      const message = locationErrorMessage(err);
      if (message) setError(message);
    };

    // Pull a fresh fix. High accuracy can be slow or unavailable on some
    // devices - degrade to standard accuracy so the user always has a recent,
    // corrected position.
    const requestPosition = (useHighAccuracy: boolean) => {
      if (requesting) return;
      requesting = true;

      navigator.geolocation.getCurrentPosition(
        (position) => {
          requesting = false;
          handleSuccess(position, useHighAccuracy ? "high" : "standard");
        },
        (err) => {
          requesting = false;
          if (useHighAccuracy && err.code === err.TIMEOUT) {
            requestPosition(false);
            return;
          }
          handleError(err);
        },
        {
          enableHighAccuracy: useHighAccuracy,
          maximumAge: useHighAccuracy ? 30_000 : 60_000,
          timeout: 12_000,
        },
      );
    };

    // 1) Immediate fix so the radar centers on the user right away.
    requestPosition(highAccuracy);

    // 2) Continuous push updates where the browser supports watchPosition.
    if (typeof navigator.geolocation.watchPosition === "function") {
      watchId = navigator.geolocation.watchPosition(
        (position) => handleSuccess(position, "high"),
        handleError,
        {
          enableHighAccuracy: highAccuracy,
          maximumAge: 60_000,
          timeout: 30_000,
        },
      );
    }

    // 3) Pull-based correction loop: keeps the fix fresh even when the
    //    browser does not support watchPosition or stops reporting movement.
    timer = setInterval(() => requestPosition(highAccuracy), refreshMs);

    return () => {
      requesting = false;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      if (timer !== null) clearInterval(timer);
    };
  }, [refreshMs, highAccuracy]);

  return {
    coords,
    source,
    accuracy: coords?.accuracy,
    updatedAt,
    error,
    formatted: coords
      ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
      : null,
  };
}
