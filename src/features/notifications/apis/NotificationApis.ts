import ENDPOINT from '@/src/core/constants/endpoints';
import apiClient from '@/src/core/services/ApiCLient';
import {
  NotificationApiEnvelope,
  NotificationItem,
  NotificationPreferences,
  RegisterDevicePayload,
  UpdateNotificationPreferencesPayload,
  UserDeviceDto,
} from '../models/NotificationModels';

class NotificationApis {
  async registerDevice(payload: RegisterDevicePayload): Promise<{
    device_id: string;
    platform: string;
    is_active: boolean;
  }> {
    const response = await apiClient.post<
      NotificationApiEnvelope<{
        device_id: string;
        platform: string;
        is_active: boolean;
      }>
    >(ENDPOINT.notifications.devices, payload);
    return response.data.data;
  }

  async unregisterDevice(deviceId: string): Promise<void> {
    await apiClient.delete(ENDPOINT.notifications.deleteDevice(deviceId));
  }

  async getMyDevices(): Promise<UserDeviceDto[]> {
    const response = await apiClient.get<NotificationApiEnvelope<UserDeviceDto[]>>(
      ENDPOINT.notifications.devices,
    );
    return response.data.data || [];
  }

  async getPreferences(): Promise<NotificationPreferences> {
    const response = await apiClient.get<NotificationApiEnvelope<NotificationPreferences>>(
      ENDPOINT.notifications.preferences,
    );
    return response.data.data;
  }

  async updatePreferences(
    payload: UpdateNotificationPreferencesPayload,
  ): Promise<NotificationPreferences> {
    const response = await apiClient.put<NotificationApiEnvelope<NotificationPreferences>>(
      ENDPOINT.notifications.preferences,
      payload,
    );
    return response.data.data;
  }

  async getMyNotifications(limit = 20, offset = 0): Promise<NotificationItem[]> {
    const response = await apiClient.get<NotificationApiEnvelope<NotificationItem[]>>(
      ENDPOINT.notifications.my,
      { params: { limit, offset } },
    );
    return response.data.data || [];
  }
}

export default new NotificationApis();
