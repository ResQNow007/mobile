import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import { IncidentResponse } from '@/src/features/incidents/models/IncidentModels';
import {
  analyzeProgressAlongRoute,
  haversineDistanceMeters,
} from '../utils/routeGeometryUtils';
import PlannedRouteController from '../services/PlannedRouteController';
import {
  RECALCULATION_COOLDOWN_MS,
  setDeviationThresholdMeters,
} from '../presentation/redux/missionRouteSlice';
import { DirectionsStep } from '../models/DirectionsModels';

const ACTIVE_NAVIGATION_RESPONDER_STATUSES = new Set(['ACCEPTED', 'EN_ROUTE']);
const DESTINATION_CHANGE_THRESHOLD_METERS = 5;

export interface UsePlannedRouteOptions {
  deviationThresholdMeters?: number;
  enableAutoTracking?: boolean;
}

const findNextNavigationStep = (
  steps: DirectionsStep[],
  userLat?: number,
  userLon?: number
): DirectionsStep | null => {
  if (!steps.length) return null;
  if (typeof userLat !== 'number' || typeof userLon !== 'number') {
    return steps[0];
  }

  let closestIndex = 0;
  let closestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < steps.length; i++) {
    const [lon, lat] = steps[i].maneuver.location;
    const d = haversineDistanceMeters(
      { latitude: userLat, longitude: userLon },
      { latitude: lat, longitude: lon }
    );
    if (d < closestDist) {
      closestDist = d;
      closestIndex = i;
    }
  }

  // If the responder has nearly passed the closest maneuver (< 25m), preview the next step if any
  if (closestDist < 25 && closestIndex + 1 < steps.length) {
    return steps[closestIndex + 1];
  }
  return steps[closestIndex];
};

export const usePlannedRoute = (options: UsePlannedRouteOptions = {}) => {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const myInterventions = useAppSelector((state) => state.incidents.myInterventions);
  const nearbyIncidents = useAppSelector((state) => state.incidents.nearbyIncidents);
  const incidentResponders = useAppSelector(
    (state) => state.incidents.incidentResponders
  );
  const deviceCoords = useAppSelector((state) => state.geolocation.deviceCoords);
  const {
    plannedRoute,
    activeIncidentId,
    isCalculating,
    error,
    deviationThresholdMeters: storedThreshold,
    lastCalculatedAtMs,
  } = useAppSelector((state) => state.missionRoute);

  const userId = user?.id ?? null;
  const isResponder =
    user?.roles?.some((r) => r.toUpperCase() === 'RESPONDER') ?? false;
  const effectiveDeviationThreshold =
    options.deviationThresholdMeters ?? storedThreshold;
  const autoTrack = options.enableAutoTracking ?? true;

  // Identify the current responder's active en-route mission (ACCEPTED or EN_ROUTE)
  const activeMission: IncidentResponse | null = useMemo(() => {
    if (!isResponder || !userId) return null;

    const fromInterventions = myInterventions.find(
      (inc) =>
        inc.status === 'IN_PROGRESS' &&
        inc.myResponderStatus &&
        ACTIVE_NAVIGATION_RESPONDER_STATUSES.has(inc.myResponderStatus)
    );
    if (fromInterventions) return fromInterventions;

    const fromNearby = nearbyIncidents.find((inc) => {
      if (inc.status !== 'IN_PROGRESS') return false;
      if (
        inc.myResponderStatus &&
        ACTIVE_NAVIGATION_RESPONDER_STATUSES.has(inc.myResponderStatus)
      ) {
        return true;
      }
      const participants = incidentResponders[inc.id] || [];
      return participants.some(
        (p) =>
          p.responderId === userId &&
          ACTIVE_NAVIGATION_RESPONDER_STATUSES.has(p.status)
      );
    });
    return fromNearby ?? null;
  }, [isResponder, userId, myInterventions, nearbyIncidents, incidentResponders]);

  const attemptedInitialKeyRef = useRef<string | null>(null);

  const missionKey = activeMission
    ? `${activeMission.id}:${activeMission.latitude.toFixed(5)}:${activeMission.longitude.toFixed(5)}`
    : null;

  // Clear route when mission ends, responder arrives/withdraws, or logs out
  useEffect(() => {
    if (!autoTrack) return;
    if (!activeMission) {
      if (plannedRoute || activeIncidentId || isCalculating) {
        attemptedInitialKeyRef.current = null;
        PlannedRouteController.reset(dispatch);
      }
      return;
    }

    // Trigger initial calculation or recalculate if incident/destination changed
    const destinationChanged =
      plannedRoute &&
      (plannedRoute.incidentId !== activeMission.id ||
        haversineDistanceMeters(plannedRoute.destination, {
          latitude: activeMission.latitude,
          longitude: activeMission.longitude,
        }) > DESTINATION_CHANGE_THRESHOLD_METERS);

    const needsInitialCalculation =
      (!plannedRoute && !error && attemptedInitialKeyRef.current !== missionKey) ||
      destinationChanged;

    if (needsInitialCalculation && !isCalculating) {
      console.info('[usePlannedRoute] Triggering route calculation', {
        incidentId: activeMission.id,
        reason: destinationChanged ? 'destination_changed' : 'initial_mission_load',
      });
      attemptedInitialKeyRef.current = missionKey;
      void PlannedRouteController.calculateForMission(
        dispatch,
        {
          incidentId: activeMission.id,
          latitude: activeMission.latitude,
          longitude: activeMission.longitude,
        },
        {
          origin: deviceCoords
            ? {
                latitude: deviceCoords.latitude,
                longitude: deviceCoords.longitude,
              }
            : null,
          force: Boolean(destinationChanged),
        }
      );
    }
  }, [
    autoTrack,
    activeMission,
    missionKey,
    plannedRoute,
    activeIncidentId,
    isCalculating,
    error,
    deviceCoords,
    dispatch,
  ]);

  // Live progress + off-route deviation monitoring
  const progress = useMemo(() => {
    if (!plannedRoute) return null;
    if (!deviceCoords) {
      return {
        deviationMeters: 0,
        remainingDistanceMeters: plannedRoute.distanceMeters,
        remainingDurationSeconds: plannedRoute.durationSeconds,
      };
    }
    return analyzeProgressAlongRoute(
      {
        latitude: deviceCoords.latitude,
        longitude: deviceCoords.longitude,
      },
      plannedRoute.geometry.coordinates,
      plannedRoute.distanceMeters,
      plannedRoute.durationSeconds
    );
  }, [plannedRoute, deviceCoords]);

  useEffect(() => {
    if (
      !autoTrack ||
      !activeMission ||
      !plannedRoute ||
      !deviceCoords ||
      !progress ||
      isCalculating ||
      plannedRoute.incidentId !== activeMission.id
    ) {
      return;
    }

    if (progress.deviationMeters <= effectiveDeviationThreshold) {
      return;
    }

    const now = Date.now();
    if (lastCalculatedAtMs && now - lastCalculatedAtMs < RECALCULATION_COOLDOWN_MS) {
      console.debug('[usePlannedRoute] Off-route detected but recalculation cooldown active', {
        incidentId: activeMission.id,
        deviationMeters: Math.round(progress.deviationMeters),
        thresholdMeters: effectiveDeviationThreshold,
        remainingCooldownMs: RECALCULATION_COOLDOWN_MS - (now - lastCalculatedAtMs),
      });
      return;
    }

    console.info('[usePlannedRoute] Responder deviated from planned route, recalculating', {
      incidentId: activeMission.id,
      deviationMeters: Math.round(progress.deviationMeters),
      thresholdMeters: effectiveDeviationThreshold,
    });

    void PlannedRouteController.calculateForMission(
      dispatch,
      {
        incidentId: activeMission.id,
        latitude: activeMission.latitude,
        longitude: activeMission.longitude,
      },
      {
        origin: {
          latitude: deviceCoords.latitude,
          longitude: deviceCoords.longitude,
        },
      }
    );
  }, [
    autoTrack,
    activeMission,
    plannedRoute,
    deviceCoords,
    progress,
    effectiveDeviationThreshold,
    lastCalculatedAtMs,
    isCalculating,
    dispatch,
  ]);

  const recalculateRoute = useCallback(async () => {
    if (!activeMission) return null;
    console.info('[usePlannedRoute] Manual route recalculation requested', {
      incidentId: activeMission.id,
    });
    return PlannedRouteController.calculateForMission(
      dispatch,
      {
        incidentId: activeMission.id,
        latitude: activeMission.latitude,
        longitude: activeMission.longitude,
      },
      {
        forceFreshPosition: true,
        force: true,
      }
    );
  }, [activeMission, dispatch]);

  const updateDeviationThreshold = useCallback(
    (meters: number) => {
      dispatch(setDeviationThresholdMeters(meters));
    },
    [dispatch]
  );

  const activePlannedRoute =
    activeMission && plannedRoute?.incidentId === activeMission.id
      ? plannedRoute
      : null;

  const nextStep = useMemo(
    () =>
      activePlannedRoute
        ? findNextNavigationStep(
            activePlannedRoute.steps,
            deviceCoords?.latitude,
            deviceCoords?.longitude
          )
        : null,
    [activePlannedRoute, deviceCoords?.latitude, deviceCoords?.longitude]
  );

  return {
    activeMission,
    plannedRoute: activePlannedRoute,
    isCalculatingRoute: isCalculating,
    routeError: error,
    remainingDistanceMeters:
      progress?.remainingDistanceMeters ?? activePlannedRoute?.distanceMeters ?? null,
    remainingDurationSeconds:
      progress?.remainingDurationSeconds ?? activePlannedRoute?.durationSeconds ?? null,
    deviationMeters: progress?.deviationMeters ?? 0,
    deviationThresholdMeters: effectiveDeviationThreshold,
    nextStep,
    recalculateRoute,
    updateDeviationThreshold,
  };
};

export default usePlannedRoute;
