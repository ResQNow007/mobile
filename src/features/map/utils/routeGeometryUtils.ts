import { LatLonCoordinate } from '../models/DirectionsModels';

const EARTH_RADIUS_METERS = 6_371_000;
const DEG_TO_RAD = Math.PI / 180;

export interface RouteProgressAnalysis {
  deviationMeters: number;
  remainingDistanceMeters: number;
  remainingDurationSeconds: number;
}

/**
 * Computes great-circle distance in meters between two WGS84 coordinates.
 */
export function haversineDistanceMeters(
  a: LatLonCoordinate,
  b: LatLonCoordinate
): number {
  const dLat = (b.latitude - a.latitude) * DEG_TO_RAD;
  const dLon = (b.longitude - a.longitude) * DEG_TO_RAD;
  const lat1 = a.latitude * DEG_TO_RAD;
  const lat2 = b.latitude * DEG_TO_RAD;

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Computes shortest distance in meters from a point to a LineString segment
 * using local equirectangular projection around the reference latitude.
 */
function projectPointToSegmentMeters(
  point: LatLonCoordinate,
  segStart: [number, number],
  segEnd: [number, number]
): { distanceMeters: number; t: number; projected: LatLonCoordinate } {
  const refLatRad = point.latitude * DEG_TO_RAD;
  const cosLat = Math.cos(refLatRad);

  const toXY = (lon: number, lat: number): [number, number] => [
    (lon - point.longitude) * DEG_TO_RAD * EARTH_RADIUS_METERS * cosLat,
    (lat - point.latitude) * DEG_TO_RAD * EARTH_RADIUS_METERS,
  ];

  const [ax, ay] = toXY(segStart[0], segStart[1]);
  const [bx, by] = toXY(segEnd[0], segEnd[1]);
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  }

  const px = ax + t * dx;
  const py = ay + t * dy;

  return {
    distanceMeters: Math.hypot(px, py),
    t,
    projected: {
      longitude: segStart[0] + t * (segEnd[0] - segStart[0]),
      latitude: segStart[1] + t * (segEnd[1] - segStart[1]),
    },
  };
}

/**
 * Measures responder deviation from the planned polyline and estimates remaining distance/duration.
 */
export function analyzeProgressAlongRoute(
  position: LatLonCoordinate,
  coordinates: [number, number][],
  totalDistanceMeters: number,
  totalDurationSeconds: number
): RouteProgressAnalysis {
  if (coordinates.length === 0) {
    return {
      deviationMeters: 0,
      remainingDistanceMeters: totalDistanceMeters,
      remainingDurationSeconds: totalDurationSeconds,
    };
  }

  if (coordinates.length === 1) {
    const onlyPt: LatLonCoordinate = {
      longitude: coordinates[0][0],
      latitude: coordinates[0][1],
    };
    const dist = haversineDistanceMeters(position, onlyPt);
    return {
      deviationMeters: dist,
      remainingDistanceMeters: dist,
      remainingDurationSeconds: totalDurationSeconds,
    };
  }

  let bestDistance = Number.POSITIVE_INFINITY;
  let bestSegIdx = 0;
  let bestProjected: LatLonCoordinate = {
    longitude: coordinates[0][0],
    latitude: coordinates[0][1],
  };

  for (let i = 0; i < coordinates.length - 1; i++) {
    const proj = projectPointToSegmentMeters(
      position,
      coordinates[i],
      coordinates[i + 1]
    );
    if (proj.distanceMeters < bestDistance) {
      bestDistance = proj.distanceMeters;
      bestSegIdx = i;
      bestProjected = proj.projected;
    }
  }

  // Sum distance from bestProjected -> segEnd -> ... -> final destination
  const segEnd: LatLonCoordinate = {
    longitude: coordinates[bestSegIdx + 1][0],
    latitude: coordinates[bestSegIdx + 1][1],
  };
  let remainingGeomMeters = haversineDistanceMeters(bestProjected, segEnd);

  let totalGeomMeters = 0;
  for (let i = 0; i < coordinates.length - 1; i++) {
    const a: LatLonCoordinate = {
      longitude: coordinates[i][0],
      latitude: coordinates[i][1],
    };
    const b: LatLonCoordinate = {
      longitude: coordinates[i + 1][0],
      latitude: coordinates[i + 1][1],
    };
    const segLen = haversineDistanceMeters(a, b);
    totalGeomMeters += segLen;
    if (i > bestSegIdx) {
      remainingGeomMeters += segLen;
    }
  }

  const ratio =
    totalGeomMeters > 0
      ? Math.max(0, Math.min(1, remainingGeomMeters / totalGeomMeters))
      : 1;

  return {
    deviationMeters: bestDistance,
    remainingDistanceMeters: Math.round(
      totalDistanceMeters > 0 ? totalDistanceMeters * ratio : remainingGeomMeters
    ),
    remainingDurationSeconds: Math.round(totalDurationSeconds * ratio),
  };
}

export function formatRouteDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  const km = meters / 1000;
  return km >= 10 ? `${km.toFixed(0)} km` : `${km.toFixed(1).replace('.', ',')} km`;
}

export function formatRouteDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 60) return '< 1 min';
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins === 0 ? `${hours} h` : `${hours} h ${String(mins).padStart(2, '0')}`;
}
