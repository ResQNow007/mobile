import ENDPOINT from '@/src/core/constants/endpoints';
import apiClient from '@/src/core/services/ApiCLient';
import {
  AvailabilityResponse,
  LocationResponse,
  LocationUpdateRequest,
  NearbyRespondersResponse,
  UpdateAvailabilityRequest,
} from '../models/LocationModels';

class LocationApis {
  /**
   * Send device GPS coordinates to geolocation-service
   */
  async updateLocation(payload: LocationUpdateRequest): Promise<LocationResponse> {
    const response = await apiClient.post<LocationResponse>(
      ENDPOINT.locations.update,
      payload
    );
    return response.data;
  }

  /**
   * Stream GPS coordinates asynchronously via Kafka (returns 202 Accepted)
   */
  async streamLocation(payload: LocationUpdateRequest): Promise<void> {
    await apiClient.post(ENDPOINT.locations.stream, payload);
  }

  /**
   * Get user's own last recorded location from the backend
   */
  async getOwnLocation(): Promise<LocationResponse> {
    const response = await apiClient.get<LocationResponse>(
      ENDPOINT.locations.me
    );
    return response.data;
  }

  /**
   * Get responder's persisted availability status from backend
   * Requires ROLE_RESPONDER
   */
  async getAvailability(): Promise<AvailabilityResponse> {
    const response = await apiClient.get<AvailabilityResponse>(
      ENDPOINT.locations.availability
    );
    return response.data;
  }

  /**
   * Update responder availability status (active / inactive)
   * Requires ROLE_RESPONDER
   */
  async updateAvailability(payload: UpdateAvailabilityRequest): Promise<AvailabilityResponse> {
    const response = await apiClient.patch<AvailabilityResponse>(
      ENDPOINT.locations.availability,
      payload
    );
    return response.data;
  }

  /**
   * Find available responders near specified coordinates
   * Requires ROLE_USER, ROLE_RESPONDER or ROLE_ADMIN
   */
  async getNearbyResponders(
    latitude: number,
    longitude: number,
    options?: { radiusKm?: number; progressive?: boolean }
  ): Promise<NearbyRespondersResponse> {
    const response = await apiClient.get<NearbyRespondersResponse>(
      ENDPOINT.locations.nearbyResponders,
      {
        params: {
          latitude,
          longitude,
          radiusKm: options?.radiusKm,
          progressive: options?.progressive ?? false,
        },
      }
    );
    return response.data;
  }
}

export default new LocationApis();
