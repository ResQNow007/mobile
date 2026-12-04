import { getActiveLocationProvider } from '@/src/features/geolocation/providers/LocationProviderManager';
import type { AppDispatch } from '@/src/core/redux/store';
import MapboxDirectionsService from './MapboxDirectionsService';
import { LatLonCoordinate, PlannedRoute } from '../models/DirectionsModels';
import {
  clearPlannedRoute,
  setPlannedRouteError,
  setPlannedRouteSuccess,
  startRouteCalculation,
} from '../presentation/redux/missionRouteSlice';

export interface MissionDestinationTarget {
  incidentId: string;
  latitude: number;
  longitude: number;
}

export interface CalculateRouteOptions {
  origin?: LatLonCoordinate | null;
  forceFreshPosition?: boolean;
  force?: boolean;
}

const isAbortError = (err: unknown): boolean => {
  if (!err || typeof err !== 'object') return false;
  return (err as { name?: unknown }).name === 'AbortError';
};

class PlannedRouteController {
  private abortController: AbortController | null = null;
  private latestSeq = 0;
  private inFlightMissionId: string | null = null;
  private activePromise: Promise<PlannedRoute | null> | null = null;

  /**
   * Cancels any in-flight Mapbox Directions request and invalidates older responses.
   */
  cancel(): void {
    this.latestSeq += 1;
    if (this.abortController) {
      console.debug('[PlannedRouteController] Cancelling in-flight route request', {
        missionId: this.inFlightMissionId,
      });
      this.abortController.abort();
      this.abortController = null;
    }
    this.inFlightMissionId = null;
    this.activePromise = null;
  }

  /**
   * Resolves current responder GPS, calls Mapbox Directions API, and updates Redux state.
   * Deduplicates concurrent calls for the same mission unless force=true.
   */
  async calculateForMission(
    dispatch: AppDispatch,
    target: MissionDestinationTarget,
    options: CalculateRouteOptions = {}
  ): Promise<PlannedRoute | null> {
    if (
      !options.force &&
      this.activePromise &&
      this.inFlightMissionId === target.incidentId
    ) {
      console.debug('[PlannedRouteController] Skipping duplicate concurrent request', {
        incidentId: target.incidentId,
      });
      return this.activePromise;
    }

    console.info('[PlannedRouteController] Starting route calculation', {
      incidentId: target.incidentId,
      force: Boolean(options.force),
      forceFreshPosition: Boolean(options.forceFreshPosition),
      hasOriginOverride: Boolean(options.origin),
    });

    // Cancel any previous mission's or stale request before starting a new one
    this.cancel();
    const seq = this.latestSeq;
    const controller = new AbortController();
    this.abortController = controller;
    this.inFlightMissionId = target.incidentId;

    dispatch(startRouteCalculation(target.incidentId));

    const task = (async (): Promise<PlannedRoute | null> => {
      try {
        let origin: LatLonCoordinate | null =
          !options.forceFreshPosition && options.origin ? options.origin : null;

        if (!origin) {
          console.debug('[PlannedRouteController] Fetching fresh GPS coordinates');
          const fresh = await getActiveLocationProvider().getCurrentPosition();
          origin = {
            latitude: fresh.latitude,
            longitude: fresh.longitude,
          };
        }

        if (seq !== this.latestSeq || controller.signal.aborted) {
          console.debug('[PlannedRouteController] Discarding stale route request after GPS', {
            incidentId: target.incidentId,
          });
          return null;
        }

        const destination: LatLonCoordinate = {
          latitude: target.latitude,
          longitude: target.longitude,
        };

        const result = await MapboxDirectionsService.getRoute(
          origin,
          destination,
          controller.signal
        );

        if (seq !== this.latestSeq || controller.signal.aborted) {
          console.debug('[PlannedRouteController] Discarding stale Directions response', {
            incidentId: target.incidentId,
          });
          return null;
        }

        const plannedRoute: PlannedRoute = {
          ...result,
          incidentId: target.incidentId,
          origin,
          destination,
          calculatedAt: new Date().toISOString(),
        };

        dispatch(setPlannedRouteSuccess(plannedRoute));
        console.info('[PlannedRouteController] plannedRoute stored in Redux', {
          incidentId: target.incidentId,
          distanceMeters: Math.round(plannedRoute.distanceMeters),
          durationSeconds: Math.round(plannedRoute.durationSeconds),
        });
        return plannedRoute;
      } catch (err: unknown) {
        if (seq !== this.latestSeq || controller.signal.aborted || isAbortError(err)) {
          console.debug('[PlannedRouteController] Request aborted/ignored cleanly', {
            incidentId: target.incidentId,
          });
          return null;
        }
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Impossible de calculer l'itinéraire routier.";
        console.error('[PlannedRouteController] Route calculation failed', {
          incidentId: target.incidentId,
          error: message,
        });
        dispatch(
          setPlannedRouteError({
            incidentId: target.incidentId,
            error: message,
          })
        );
        return null;
      } finally {
        if (seq === this.latestSeq) {
          this.abortController = null;
          this.inFlightMissionId = null;
          this.activePromise = null;
        }
      }
    })();

    this.activePromise = task;
    return task;
  }

  /**
   * Aborts pending calls and clears planned route from Redux.
   */
  reset(dispatch: AppDispatch): void {
    console.info('[PlannedRouteController] Resetting plannedRoute state');
    this.cancel();
    dispatch(clearPlannedRoute());
  }
}

export default new PlannedRouteController();
