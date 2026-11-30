import { useCallback, useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import LocationService from '@/src/features/geolocation/services/LocationService';
import LocationApis from '@/src/features/geolocation/apis/LocationApis';
import {
  setPermission,
  setDeviceCoords,
  setServerLocation,
  setTracking,
  setLoading,
  setError,
} from '@/src/features/geolocation/presentation/redux/geolocationSlice';
import type { LocationSubscription } from 'expo-location';
import type { LocationCoordinates } from '@/src/features/geolocation/models/LocationModels';

/**
 * Hook to manage device GPS: permission, current position, tracking & backend sync.
 */
export const useLocation = () => {
  const dispatch = useAppDispatch();
  const { permissionGranted, deviceCoords, serverLocation, isTracking, isLoading, error } =
    useAppSelector((state) => state.geolocation);

  const watchRef = useRef<LocationSubscription | null>(null);

  /**
   * Request GPS permission from the OS
   */
  const requestPermission = useCallback(async (): Promise<boolean> => {
    try {
      const granted = await LocationService.requestPermission();
      dispatch(setPermission(granted));
      return granted;
    } catch (err) {
      dispatch(setError('Impossible de demander la permission de localisation.'));
      return false;
    }
  }, [dispatch]);

  /**
   * Fetch the current device position once and sync it with the backend.
   */
  const fetchCurrentPosition = useCallback(async () => {
    dispatch(setLoading(true));
    try {
      const coords = await LocationService.getCurrentPosition();
      dispatch(setDeviceCoords(coords));

      // Sync with backend
      const response = await LocationApis.updateLocation({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
      });
      dispatch(setServerLocation(response));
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
  }, [dispatch]);

  /**
   * Start continuous GPS tracking in the foreground with backend sync.
   */
  const startTracking = useCallback(
    async (intervalMs: number = 15_000) => {
      if (watchRef.current) return; // already tracking

      try {
        const subscription = await LocationService.watchPosition(async (coords: LocationCoordinates) => {
          dispatch(setDeviceCoords(coords));

          // Sync with backend silently
          try {
            const response = await LocationApis.updateLocation({
              latitude: coords.latitude,
              longitude: coords.longitude,
              accuracy: coords.accuracy,
            });
            dispatch(setServerLocation(response));
          } catch {
            // Fail silently for periodic sync - will retry next tick
          }
        }, intervalMs);

        watchRef.current = subscription;
        dispatch(setTracking(true));
      } catch (err: any) {
        dispatch(setError('Impossible de démarrer le suivi GPS.'));
      }
    },
    [dispatch]
  );

  /**
   * Stop continuous GPS tracking.
   */
  const stopTracking = useCallback(() => {
    if (watchRef.current) {
      watchRef.current.remove();
      watchRef.current = null;
    }
    dispatch(setTracking(false));
  }, [dispatch]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (watchRef.current) {
        watchRef.current.remove();
        watchRef.current = null;
      }
    };
  }, []);

  return {
    permissionGranted,
    deviceCoords,
    serverLocation,
    isTracking,
    isLoading,
    error,
    requestPermission,
    fetchCurrentPosition,
    startTracking,
    stopTracking,
  };
};

export default useLocation;
