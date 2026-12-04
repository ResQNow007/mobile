import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';
import { Platform } from 'react-native';
import ToastService from '@/src/core/components/ToastService';
import { getDeviceId, getDeviceName } from '@/src/core/utils/deviceInfo';
import NotificationApis from '../apis/NotificationApis';
import { DevicePlatform } from '../models/NotificationModels';

export const RESQNOW_ANDROID_CHANNEL_ID = 'resqnow-alerts';

export type PushRegistrationState =
  | 'idle'
  | 'registered'
  | 'permission_denied'
  | 'unsupported_device'
  | 'error';

export interface PushRegistrationStatus {
  state: PushRegistrationState;
  token?: string;
  error?: string;
}

let handlerInitialized = false;
const FOREGROUND_DEDUP_TTL_MS = 5_000;

class PushNotificationService {
  private lastToken: string | null = null;
  private syncingToken: string | null = null;
  private syncPromise: Promise<void> | null = null;
  private registrationPromise: Promise<PushRegistrationStatus> | null = null;
  private syncEnabled = false;
  private recentForegroundIds = new Map<string, number>();
  private lastStatus: PushRegistrationStatus = { state: 'idle' };

  setSyncEnabled(enabled: boolean): void {
    this.syncEnabled = enabled;
    if (!enabled) {
      this.lastToken = null;
    }
  }

  private isAndroidExpoGo(): boolean {
    return Platform.OS === 'android' && isRunningInExpoGo();
  }

  /**
   * Configures foreground notification presentation and Android notification channel.
   * Safe to call multiple times; executes once.
   */
  initializeForegroundHandler(): void {
    if (handlerInitialized) return;
    handlerInitialized = true;

    // In foreground, notifications are displayed as an in-app toast by addNotificationReceivedListener.
    // Suppress OS banner/tray presentation here so open apps don't show both in-app + system notifications.
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });

    if (Platform.OS === 'android' && !isRunningInExpoGo()) {
      Notifications.setNotificationChannelAsync(RESQNOW_ANDROID_CHANNEL_ID, {
        name: 'Alertes ResQNow',
        description: 'Alertes SOS, interventions et mises à jour de secours',
        importance: AndroidImportance.MAX,
        vibrationPattern: [0, 300, 200, 300],
        lightColor: '#D72638',
        enableLights: true,
        enableVibrate: true,
      }).catch((err) => {
        console.warn('[PushNotificationService] Failed to create Android channel:', err);
      });
    }
  }

  getStatus(): PushRegistrationStatus {
    return this.lastStatus;
  }

  /**
   * Requests notification permission, obtains the native FCM/APNs device push token,
   * and registers it with notification-service.
   */
  async registerForPushNotifications(): Promise<PushRegistrationStatus> {
    if (this.registrationPromise) {
      return this.registrationPromise;
    }

    this.registrationPromise = this.performRegisterForPushNotifications().finally(() => {
      this.registrationPromise = null;
    });
    return this.registrationPromise;
  }

  private async performRegisterForPushNotifications(): Promise<PushRegistrationStatus> {
    this.initializeForegroundHandler();
    this.syncEnabled = true;

    if (Platform.OS === 'web') {
      this.lastStatus = {
        state: 'unsupported_device',
        error: 'Les notifications push mobiles ne sont pas activées sur le Web.',
      };
      return this.lastStatus;
    }

    if (this.isAndroidExpoGo()) {
      this.lastStatus = {
        state: 'unsupported_device',
        error: 'Les notifications push Android ne sont pas disponibles dans Expo Go (utilisez un development build).',
      };
      return this.lastStatus;
    }

    if (!Device.isDevice) {
      this.lastStatus = {
        state: 'unsupported_device',
        error: 'Un appareil physique est requis pour recevoir les notifications push.',
      };
      return this.lastStatus;
    }

    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        this.lastStatus = {
          state: 'permission_denied',
          error: 'Permission de notifications refusée par l’utilisateur.',
        };
        return this.lastStatus;
      }

      const tokenResponse = await Notifications.getDevicePushTokenAsync();
      const rawToken =
        typeof tokenResponse.data === 'string'
          ? tokenResponse.data
          : JSON.stringify(tokenResponse.data);

      if (!rawToken) {
        this.lastStatus = {
          state: 'error',
          error: 'Token push vide retourné par l’appareil.',
        };
        return this.lastStatus;
      }

      await this.syncTokenWithBackend(rawToken);
      this.lastStatus = {
        state: 'registered',
        token: rawToken,
      };
      return this.lastStatus;
    } catch (err: any) {
      const message = err?.message || 'Erreur lors de la configuration des notifications push.';
      console.warn('[PushNotificationService] Registration skipped/failed:', message);
      this.lastStatus = {
        state: 'error',
        error: message,
      };
      return this.lastStatus;
    }
  }

  async syncTokenWithBackend(pushToken: string): Promise<void> {
    if (!pushToken) {
      return;
    }
    if (this.lastToken === pushToken) {
      return;
    }
    if (this.syncPromise && this.syncingToken === pushToken) {
      return this.syncPromise;
    }

    this.syncingToken = pushToken;
    const currentSync = (async () => {
      const deviceId = await getDeviceId();
      const platform: DevicePlatform =
        Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';

      await NotificationApis.registerDevice({
        device_id: deviceId,
        platform,
        push_token: pushToken,
        app_version: Constants.expoConfig?.version ?? '1.0.0',
        device_name: getDeviceName(),
      });

      this.lastToken = pushToken;
    })().finally(() => {
      if (this.syncPromise === currentSync) {
        this.syncPromise = null;
        this.syncingToken = null;
      }
    });

    this.syncPromise = currentSync;
    return currentSync;
  }

  /**
   * Unregisters the current device from notification-service (typically on logout).
   */
  async unregisterCurrentDevice(): Promise<void> {
    this.syncEnabled = false;
    try {
      const deviceId = await getDeviceId();
      await NotificationApis.unregisterDevice(deviceId);
    } catch (err) {
      console.warn('[PushNotificationService] Failed to unregister device:', err);
    } finally {
      this.lastToken = null;
      this.syncingToken = null;
      this.syncPromise = null;
      this.lastStatus = { state: 'idle' };
    }
  }

  private shouldDisplayForegroundToast(notification: Notifications.Notification): boolean {
    const now = Date.now();
    for (const [key, expiresAt] of this.recentForegroundIds.entries()) {
      if (expiresAt <= now) {
        this.recentForegroundIds.delete(key);
      }
    }

    const identifier = notification.request.identifier;
    const data = (notification.request.content.data ?? {}) as Record<string, unknown>;
    const dedupKey =
      (typeof data.event_id === 'string' && data.event_id) ||
      identifier ||
      `${notification.request.content.title ?? ''}:${notification.request.content.body ?? ''}`;

    const expiresAt = this.recentForegroundIds.get(dedupKey);
    if (expiresAt && expiresAt > now) {
      return false;
    }
    this.recentForegroundIds.set(dedupKey, now + FOREGROUND_DEDUP_TTL_MS);
    return true;
  }

  /**
   * Attaches foreground received, tap response, and OS token rotation listeners.
   * Returns an unsubscribe cleanup callback.
   */
  attachListeners(onNotificationTap: (data: Record<string, unknown>) => void): () => void {
    this.initializeForegroundHandler();

    const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
      if (!this.shouldDisplayForegroundToast(notification)) {
        return;
      }
      const title = notification.request.content.title;
      const body = notification.request.content.body;
      if (title || body) {
        ToastService.info(body ? `${title ? title + ' — ' : ''}${body}` : String(title));
      }
    });

    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
      onNotificationTap(data);
    });

    let tokenSub: Notifications.EventSubscription | null = null;
    if (!this.isAndroidExpoGo()) {
      try {
        tokenSub = Notifications.addPushTokenListener((devicePushToken) => {
          if (!this.syncEnabled) {
            return;
          }
          const newToken =
            typeof devicePushToken.data === 'string'
              ? devicePushToken.data
              : JSON.stringify(devicePushToken.data);

          if (newToken && newToken !== this.lastToken && newToken !== this.syncingToken) {
            this.syncTokenWithBackend(newToken).catch((err) => {
              console.warn('[PushNotificationService] Failed to sync rotated token:', err);
            });
          }
        });
      } catch (err) {
        console.warn('[PushNotificationService] Push token listener unavailable:', err);
      }
    }

    // Check if the app was launched from a killed state by tapping a notification
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          const data = (response.notification.request.content.data ?? {}) as Record<
            string,
            unknown
          >;
          onNotificationTap(data);
        }
      })
      .catch(() => {
        // ignore
      });

    return () => {
      receivedSub.remove();
      responseSub.remove();
      tokenSub?.remove();
    };
  }
}

export default new PushNotificationService();
