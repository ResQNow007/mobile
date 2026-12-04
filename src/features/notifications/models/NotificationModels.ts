export type DevicePlatform = 'android' | 'ios' | 'web';

export interface RegisterDevicePayload {
  device_id: string;
  platform: DevicePlatform;
  push_token: string;
  app_version?: string;
  device_name?: string;
}

export interface UserDeviceDto {
  id: string;
  user_id: string;
  device_id: string;
  platform: DevicePlatform;
  push_token: string;
  app_version?: string;
  device_name?: string;
  is_active: boolean;
  last_seen_at?: string;
  created_at: string;
  updated_at: string;
}

export interface NotificationPreferences {
  user_id?: string;
  incident_updates: boolean;
  dispatch_alerts: boolean;
  responder_updates: boolean;
  system_alerts: boolean;
  updated_at?: string;
}

export interface UpdateNotificationPreferencesPayload {
  incident_updates: boolean;
  dispatch_alerts: boolean;
  responder_updates: boolean;
  system_alerts: boolean;
}

export interface NotificationItem {
  id: string;
  event_id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  status: string;
  created_at: string;
}

export interface NotificationApiEnvelope<T> {
  success: boolean;
  action: string;
  message?: string;
  data: T;
}
