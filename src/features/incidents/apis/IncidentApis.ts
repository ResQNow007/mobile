import ENDPOINT from '@/src/core/constants/endpoints';
import apiClient from '@/src/core/services/ApiCLient';
import {
  CreateIncidentRequest,
  IncidentResponderResponse,
  IncidentResponse,
  UpdateResponderStatusRequest,
} from '../models/IncidentModels';

class IncidentApis {
  /**
   * Create an emergency incident / SOS
   */
  async createIncident(payload: CreateIncidentRequest): Promise<IncidentResponse> {
    const response = await apiClient.post<IncidentResponse>(
      ENDPOINT.incidents.create,
      payload
    );
    return response.data;
  }

  /**
   * Get all incidents created by current user
   */
  async getMyIncidents(): Promise<IncidentResponse[]> {
    const response = await apiClient.get<IncidentResponse[]>(
      ENDPOINT.incidents.my
    );
    return response.data;
  }

  /**
   * Find active incidents nearby (for RESPONDER / ADMIN)
   */
  async getNearbyIncidents(
    latitude: number,
    longitude: number,
    radiusKm: number = 10
  ): Promise<IncidentResponse[]> {
    const response = await apiClient.get<IncidentResponse[]>(
      ENDPOINT.incidents.nearby,
      {
        params: {
          latitude,
          longitude,
          radiusKm,
        },
      }
    );
    return response.data;
  }

  /**
   * Get single incident details
   */
  async getIncidentById(incidentId: string): Promise<IncidentResponse> {
    const response = await apiClient.get<IncidentResponse>(
      ENDPOINT.incidents.byId(incidentId)
    );
    return response.data;
  }

  /**
   * Get responders involved in an incident
   */
  async getIncidentResponders(incidentId: string): Promise<IncidentResponderResponse[]> {
    const response = await apiClient.get<IncidentResponderResponse[]>(
      ENDPOINT.incidents.responders(incidentId)
    );
    return response.data;
  }

  /**
   * Accept an incident as a responder (moves to IN_PROGRESS)
   */
  async acceptIncident(incidentId: string): Promise<IncidentResponderResponse> {
    const response = await apiClient.post<IncidentResponderResponse>(
      ENDPOINT.incidents.accept(incidentId)
    );
    return response.data;
  }

  /**
   * Decline an incident as a responder
   */
  async declineIncident(incidentId: string): Promise<void> {
    await apiClient.post(ENDPOINT.incidents.decline(incidentId));
  }

  /**
   * Update responder status on an incident (EN_ROUTE, ARRIVED, WITHDRAWN)
   */
  async updateResponderStatus(
    incidentId: string,
    payload: UpdateResponderStatusRequest
  ): Promise<IncidentResponderResponse> {
    const response = await apiClient.patch<IncidentResponderResponse>(
      ENDPOINT.incidents.responderStatus(incidentId),
      payload
    );
    return response.data;
  }

  /**
   * Mark incident as resolved
   */
  async resolveIncident(incidentId: string): Promise<IncidentResponse> {
    const response = await apiClient.patch<IncidentResponse>(
      ENDPOINT.incidents.resolve(incidentId)
    );
    return response.data;
  }

  /**
   * Cancel an incident
   */
  async cancelIncident(incidentId: string): Promise<IncidentResponse> {
    const response = await apiClient.patch<IncidentResponse>(
      ENDPOINT.incidents.cancel(incidentId)
    );
    return response.data;
  }
}

export default new IncidentApis();
