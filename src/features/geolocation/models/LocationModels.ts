export interface LocationCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude?: number | null;
  heading?: number | null;
  speed?: number | null;
  timestamp?: number;
}

export interface LocationUpdateRequest {
  latitude: number;
  longitude: number;
  accuracy: number;
  incidentId?: string;
}

export interface LocationResponse {
  userId: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  updatedAt: string;
}

export interface UpdateAvailabilityRequest {
  available: boolean;
}

export interface AvailabilityResponse {
  responderId: string;
  available: boolean;
  updatedAt: string;
}

export interface NearbyResponderResponse {
  responderId: string;
  distanceMeters: number;
  latitude?: number;
  longitude?: number;
}

export interface NearbyRespondersResponse {
  radiusKm: number;
  responders: NearbyResponderResponse[];
}
