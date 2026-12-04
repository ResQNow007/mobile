import { useCallback, useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import LocationApis from '@/src/features/geolocation/apis/LocationApis';
import { setAvailability } from '@/src/features/geolocation/presentation/redux/geolocationSlice';
import type { AvailabilityResponse } from '@/src/features/geolocation/models/LocationModels';

let inFlightAvailabilityRequest: Promise<AvailabilityResponse> | null = null;

/**
 * Hook to manage responder availability toggle.
 * Only relevant for users with ROLE_RESPONDER.
 */
export const useResponderAvailability = () => {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const availability = useAppSelector((state) => state.geolocation.availability);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isResponder = user?.roles?.includes('RESPONDER') ?? false;
  const isAvailable = availability?.available ?? false;

  const fetchAvailability = useCallback(async () => {
    if (!isResponder) return;

    setIsUpdating(true);
    setError(null);
    try {
      if (!inFlightAvailabilityRequest) {
        inFlightAvailabilityRequest = LocationApis.getAvailability().finally(() => {
          inFlightAvailabilityRequest = null;
        });
      }
      const response = await inFlightAvailabilityRequest;
      dispatch(setAvailability(response));
    } catch {
      setError("Impossible de récupérer votre disponibilité.");
    } finally {
      setIsUpdating(false);
    }
  }, [dispatch, isResponder]);

  useEffect(() => {
    if (!isResponder || availability !== null) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        fetchAvailability();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isResponder, availability, fetchAvailability]);

  /**
   * Toggle responder availability on the backend.
   */
  const toggleAvailability = useCallback(async () => {
    if (!isResponder) return;

    setIsUpdating(true);
    setError(null);
    try {
      const response = await LocationApis.updateAvailability({
        available: !isAvailable,
      });
      dispatch(setAvailability(response));
    } catch {
      setError("Impossible de mettre à jour votre disponibilité.");
    } finally {
      setIsUpdating(false);
    }
  }, [dispatch, isResponder, isAvailable]);

  /**
   * Explicitly set availability to a specific value.
   */
  const setAvailableTo = useCallback(
    async (available: boolean) => {
      if (!isResponder) return;

      setIsUpdating(true);
      setError(null);
      try {
        const response = await LocationApis.updateAvailability({ available });
        dispatch(setAvailability(response));
      } catch {
        setError("Impossible de mettre à jour votre disponibilité.");
      } finally {
        setIsUpdating(false);
      }
    },
    [dispatch, isResponder]
  );

  return {
    isResponder,
    isAvailable,
    isUpdating,
    error,
    fetchAvailability,
    toggleAvailability,
    setAvailableTo,
  };
};

export default useResponderAvailability;
