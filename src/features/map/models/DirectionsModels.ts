export interface LatLonCoordinate {
  latitude: number;
  longitude: number;
}

export interface GeoJsonLineString {
  type: 'LineString';
  coordinates: [number, number][];
}

export interface DirectionsManeuver {
  instruction: string;
  type?: string;
  modifier?: string;
  location: [number, number];
}

export interface DirectionsStep {
  distanceMeters: number;
  durationSeconds: number;
  name: string;
  instruction: string;
  geometry?: GeoJsonLineString;
  maneuver: DirectionsManeuver;
}

export interface DirectionsResult {
  geometry: GeoJsonLineString;
  distanceMeters: number;
  durationSeconds: number;
  steps: DirectionsStep[];
}

export interface PlannedRoute extends DirectionsResult {
  incidentId: string;
  origin: LatLonCoordinate;
  destination: LatLonCoordinate;
  calculatedAt: string;
}

export interface MapboxManeuverDto {
  instruction?: string;
  type?: string;
  modifier?: string;
  location?: number[];
}

export interface MapboxStepDto {
  distance: number;
  duration: number;
  name?: string;
  geometry?: {
    type?: string;
    coordinates?: number[][];
  };
  maneuver?: MapboxManeuverDto;
}

export interface MapboxLegDto {
  distance: number;
  duration: number;
  steps?: MapboxStepDto[];
}

export interface MapboxRouteDto {
  distance: number;
  duration: number;
  geometry?: {
    type?: string;
    coordinates?: number[][];
  };
  legs?: MapboxLegDto[];
}

export interface MapboxDirectionsApiResponse {
  code?: string;
  message?: string;
  routes?: MapboxRouteDto[];
}
