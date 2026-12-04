import ENDPOINT from '@/src/core/constants/endpoints';
import apiClient from '@/src/core/services/ApiCLient';
import {
  CreateRescueZoneRequest,
  RescueZoneResponse,
  RiskLevel,
  UpdateRescueZoneRequest,
} from '../models/RescueZoneModels';

class RescueZoneApis {
  async getZones(params?: {
    active?: boolean;
    riskLevel?: RiskLevel;
  }): Promise<RescueZoneResponse[]> {
    const response = await apiClient.get<RescueZoneResponse[]>(
      ENDPOINT.rescueZones.list,
      { params }
    );
    return response.data;
  }

  async getZoneById(zoneId: string): Promise<RescueZoneResponse> {
    const response = await apiClient.get<RescueZoneResponse>(
      ENDPOINT.rescueZones.byId(zoneId)
    );
    return response.data;
  }

  async createZone(payload: CreateRescueZoneRequest): Promise<RescueZoneResponse> {
    const response = await apiClient.post<RescueZoneResponse>(
      ENDPOINT.rescueZones.create,
      payload
    );
    return response.data;
  }

  async updateZone(
    zoneId: string,
    payload: UpdateRescueZoneRequest
  ): Promise<RescueZoneResponse> {
    const response = await apiClient.put<RescueZoneResponse>(
      ENDPOINT.rescueZones.update(zoneId),
      payload
    );
    return response.data;
  }

  async deactivateZone(zoneId: string): Promise<RescueZoneResponse> {
    const response = await apiClient.patch<RescueZoneResponse>(
      ENDPOINT.rescueZones.deactivate(zoneId)
    );
    return response.data;
  }

  async activateZone(zoneId: string): Promise<RescueZoneResponse> {
    const response = await apiClient.patch<RescueZoneResponse>(
      ENDPOINT.rescueZones.activate(zoneId)
    );
    return response.data;
  }

  async getZonesContainingPoint(
    latitude: number,
    longitude: number
  ): Promise<RescueZoneResponse[]> {
    const response = await apiClient.get<RescueZoneResponse[]>(
      ENDPOINT.rescueZones.containing,
      { params: { latitude, longitude } }
    );
    return response.data;
  }
}

export default new RescueZoneApis();
