export type IncidentStatus = 'SEARCHING' | 'IN_PROGRESS' | 'RESOLVED' | 'CANCELLED';

export type ResponderStatus = 'ACCEPTED' | 'EN_ROUTE' | 'ARRIVED' | 'WITHDRAWN';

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
}

export interface IncidentResponderResponse {
  id: string;
  incidentId: string;
  responderId: string;
  status: ResponderStatus;
  acceptedAt: string;
  arrivedAt?: string | null;
}

export interface UpdateResponderStatusRequest {
  status: ResponderStatus;
}
