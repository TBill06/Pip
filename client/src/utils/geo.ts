import type { Coordinates } from '@nav/shared';

const EARTH_RADIUS_M = 6_371_000;

export function haversineMeters(a: Coordinates, b: Coordinates): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const q =
    s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(q), Math.sqrt(1 - q));
}

/** Compass heading (0–360°) from point a to point b for smooth 3D heading-up rotation. */
export function bearingDegrees(a: Coordinates, b: Coordinates): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Minimum distance in meters from a GPS point to the closest polyline vertex. */
export function minDistanceToPolylineMeters(
  point: Coordinates,
  path: Coordinates[],
): number {
  let min = Infinity;
  for (const pt of path) {
    const d = haversineMeters(point, pt);
    if (d < min) min = d;
  }
  return min;
}

/** Move a coordinate by distanceMeters along bearingDeg (used for off-route demo nudge). */
export function offsetCoordinateMeters(
  origin: Coordinates,
  bearingDeg: number,
  distanceMeters: number,
): Coordinates {
  const rad = (bearingDeg * Math.PI) / 180;
  const dLat = (distanceMeters * Math.cos(rad)) / 111_320;
  const dLng =
    (distanceMeters * Math.sin(rad)) /
    (111_320 * Math.cos((origin.lat * Math.PI) / 180));
  return { lat: origin.lat + dLat, lng: origin.lng + dLng };
}

/** Total polyline length in meters. */
export function polylineLengthMeters(path: Coordinates[]): number {
  let sum = 0;
  for (let i = 1; i < path.length; i++) {
    sum += haversineMeters(path[i - 1]!, path[i]!);
  }
  return sum;
}

/** Sample interpolated position + compass heading at fraction t in [0, 1]. */
export function samplePolyline(
  path: Coordinates[],
  fraction: number,
): { position: Coordinates; heading: number; segmentIndex: number } {
  if (path.length === 0) {
    return { position: { lat: 47.5615, lng: -52.7126 }, heading: 0, segmentIndex: 0 };
  }
  if (path.length === 1) {
    return { position: path[0]!, heading: 0, segmentIndex: 0 };
  }

  const clamped = Math.max(0, Math.min(1, fraction));
  const total = polylineLengthMeters(path);
  const target = clamped * total;

  let walked = 0;
  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1]!;
    const curr = path[i]!;
    const seg = haversineMeters(prev, curr);
    if (walked + seg >= target || i === path.length - 1) {
      const localT = seg > 0 ? Math.min(1, Math.max(0, (target - walked) / seg)) : 0;
      const position: Coordinates = {
        lat: prev.lat + (curr.lat - prev.lat) * localT,
        lng: prev.lng + (curr.lng - prev.lng) * localT,
      };
      return {
        position,
        heading: seg > 1 ? bearingDegrees(prev, curr) : 0,
        segmentIndex: i - 1,
      };
    }
    walked += seg;
  }

  const last = path[path.length - 1]!;
  return { position: last, heading: 0, segmentIndex: path.length - 2 };
}