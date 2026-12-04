export type SimulationStatus = 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'STOPPED';

export type SimulatedResponderStatus = 'EN_ROUTE' | 'APPROACHING' | 'ARRIVED';

/** Géométrie GeoJSON telle que renvoyée par ST_AsGeoJSON. */
export interface GeoJsonGeometry {
  type: string;
  coordinates: any;
}

export interface CreateSimulationRequest {
  /** Incident réel servant de cible ; sinon latitude/longitude. */
  incidentId?: string;
  latitude?: number;
  longitude?: number;
  respondersCount?: number;
  spawnRadiusMeters?: number;
  speedKmh?: number;
  timeScale?: number;
  approachRadiusMeters?: number;
  arrivalRadiusMeters?: number;
}

export interface SimulatedResponder {
  id: string;
  label: string;
  status: SimulatedResponderStatus;
  latitude: number;
  longitude: number;
  headingDeg: number | null;
  /** Fraction de l'itinéraire parcourue (0 à 1). */
  progress: number;
  speedKmh: number;
  routeLengthMeters: number;
  remainingMeters: number;
  distanceToTargetMeters: number;
  traveledMeters: number;
  /** Temps simulé restant avant l'arrivée, en secondes (null si arrivé). */
  etaSeconds: number | null;
  arrivalRank: number | null;
  arrivedAfterSeconds: number | null;
  route: GeoJsonGeometry | null;
  traveledPath: GeoJsonGeometry | null;
}

export interface SimulationResponse {
  id: string;
  incidentId: string | null;
  status: SimulationStatus;
  targetLatitude: number;
  targetLongitude: number;
  respondersCount: number;
  spawnRadiusMeters: number;
  speedKmh: number;
  timeScale: number;
  approachRadiusMeters: number;
  arrivalRadiusMeters: number;
  simulatedElapsedSeconds: number;
  enRouteCount: number;
  approachingCount: number;
  arrivedCount: number;
  createdAt: string;
  completedAt: string | null;
  approachPerimeter: GeoJsonGeometry | null;
  spawnZone: GeoJsonGeometry | null;
  responders: SimulatedResponder[];
}
