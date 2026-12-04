import {
  RescueZoneSummary,
  RiskLevel,
} from '@/src/features/rescueZones/models/RescueZoneModels';

export type IncidentStatus = 'SEARCHING' | 'IN_PROGRESS' | 'RESOLVED' | 'CANCELLED';

export type ResponderStatus = 'ACCEPTED' | 'EN_ROUTE' | 'ARRIVED' | 'WITHDRAWN';

export type DispatchStatus = 'PENDING' | 'DISPATCHED' | 'NO_RESPONDERS_FOUND';

export interface CreateIncidentRequest {
  description?: string;
  latitude: number;
  longitude: number;
}

export interface IncidentResponse {
  id: string;
  userId: string;
  description?: string | null;
  latitude: number;
  longitude: number;
  status: IncidentStatus;
  createdAt: string;
  resolvedAt?: string | null;
  dispatchStatus?: DispatchStatus;
  notifiedRespondersCount?: number | null;
  myResponderStatus?: ResponderStatus | null;
  rescueZoneId?: string | null;
  rescueZoneName?: string | null;
  zoneRiskLevel?: RiskLevel | null;
  matchedZonesCount?: number | null;
  matchedRescueZones?: RescueZoneSummary[] | null;
}

export interface IncidentResponderResponse {
  id?: string;
  incidentId?: string;
  responderId: string;
  status: ResponderStatus;
  acceptedAt: string;
  arrivedAt?: string | null;
}

export interface UpdateResponderStatusRequest {
  status: ResponderStatus;
}

export interface PositionDto {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  recordedAt?: string | null;
}

export interface ResponderTrackingDto {
  responderId: string;
  missionId?: string | null;
  status: ResponderStatus;
  position?: PositionDto | null;
  distanceDirectMeters?: number | null;
  routeGeoJson?: {
    type: string;
    coordinates: number[][];
  } | null;
  routeLengthMeters?: number | null;
  sequence: number;
}

export interface IncidentTrackingResponse {
  incidentId: string;
  status: IncidentStatus;
  dispatchStatus: DispatchStatus;
  notifiedRespondersCount?: number | null;
  responders: ResponderTrackingDto[];
}
