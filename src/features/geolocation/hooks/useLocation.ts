import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import LocationApis from '@/src/features/geolocation/apis/LocationApis';
import { getActiveLocationProvider } from '@/src/features/geolocation/providers/LocationProviderManager';
import type { LocationSubscriptionHandle } from '@/src/features/geolocation/providers/LocationProvider';
import {
  setPermission,
  setDeviceCoords,
  setServerLocation,
  setTracking,
  setLoading,
  setError,
} from '@/src/features/geolocation/presentation/redux/geolocationSlice';
import type { LocationCoordinates } from '@/src/features/geolocation/models/LocationModels';

let sharedWatchSubscription: LocationSubscriptionHandle | null = null;
let sharedWatchMode: 'NORMAL' | 'DEMO' | null = null;
let sharedHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
let sharedLastPushAt = 0;
let sharedActiveIncidentId: string | undefined;

export function stopSharedLocationTracking(): void {
  if (sharedWatchSubscription) {
    sharedWatchSubscription.remove();
    sharedWatchSubscription = null;
  }
  if (sharedHeartbeatTimer) {
    clearInterval(sharedHeartbeatTimer);
    sharedHeartbeatTimer = null;
  }
  sharedWatchMode = null;
}

export const useLocation = () => {
  const dispatch = useAppDispatch();
  const { permissionGranted, deviceCoords, serverLocation, isTracking, isLoading, error } =
    useAppSelector((state) => state.geolocation);

  const pushCoordinates = useCallback(
    async (coords: LocationCoordinates) => {
      dispatch(setDeviceCoords(coords));
      sharedLastPushAt = Date.now();
      if (sharedActiveIncidentId) {
        await LocationApis.streamLocation({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          incidentId: sharedActiveIncidentId,
        });
      } else {
        const response = await LocationApis.updateLocation({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
        });
        dispatch(setServerLocation(response));
      }
    },
    [dispatch]
  );

  const setActiveMissionIncidentId = useCallback((incidentId?: string) => {
    sharedActiveIncidentId = incidentId;
  }, []);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    try {
      const provider = getActiveLocationProvider();
      const granted = await provider.requestPermission();
      dispatch(setPermission(granted));
      return granted;
    } catch {
      dispatch(setError('Impossible de demander la permission de localisation.'));
      return false;
    }
  }, [dispatch]);

  const fetchCurrentPosition = useCallback(async () => {
    dispatch(setLoading(true));
    try {
      const provider = getActiveLocationProvider();
      const coords = await provider.getCurrentPosition();
      await pushCoordinates(coords);
      dispatch(setLoading(false));
      return coords;
    } catch (err: any) {
      const message =
        err?.message === 'LOCATION_PERMISSION_DENIED'
          ? 'Permission de localisation refusée. Activez-la dans les paramètres.'
          : 'Impossible de récupérer votre position.';
      dispatch(setError(message));
      return null;
    }
  }, [dispatch, pushCoordinates]);

  const startTracking = useCallback(
    async (intervalMs: number = 15_000) => {
      const provider = getActiveLocationProvider();
      if (sharedWatchSubscription && sharedWatchMode === provider.mode) {
        return;
      }

      stopSharedLocationTracking();

      try {
        const subscription = await provider.watchPosition(
          async (coords: LocationCoordinates) => {
            try {
              await pushCoordinates(coords);
            } catch {
              // Silent retry on next location tick
            }
          },
          intervalMs
        );

        sharedWatchSubscription = subscription;
        sharedWatchMode = provider.mode;

        if (provider.mode === 'NORMAL') {
          // Keep backend location fresh (< 90s TTL) even when responder is stationary
          sharedHeartbeatTimer = setInterval(async () => {
            if (Date.now() - sharedLastPushAt < 30_000) return;
            try {
              const activeProvider = getActiveLocationProvider();
              if (activeProvider.mode !== 'NORMAL') return;
              const coords = await activeProvider.getCurrentPosition();
              await pushCoordinates(coords);
            } catch {
              // Silent retry on next heartbeat
            }
          }, 30_000);
        }

        dispatch(setTracking(true));
      } catch {
        dispatch(setError('Impossible de démarrer le suivi GPS.'));
      }
    },
    [dispatch, pushCoordinates]
  );

  const stopTracking = useCallback(() => {
    stopSharedLocationTracking();
    dispatch(setTracking(false));
  }, [dispatch]);

  return {
    permissionGranted,
    deviceCoords,
    serverLocation,
    isTracking,
    isLoading,
    error,
    pushCoordinates,
    requestPermission,
    fetchCurrentPosition,
    startTracking,
    stopTracking,
    setActiveMissionIncidentId,
  };
};

export default useLocation;
