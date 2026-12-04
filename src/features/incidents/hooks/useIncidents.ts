import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import IncidentApis from '@/src/features/incidents/apis/IncidentApis';
import { getActiveLocationProvider } from '@/src/features/geolocation/providers/LocationProviderManager';
import {
  addIncident,
  removeNearbyIncident,
  setCreating,
  setError,
  setIncidentResponders,
  setLoading,
  setMyIncidents,
  setMyInterventions,
  setNearbyIncidents,
  setSelectedIncident,
  updateIncidentInLists,
  upsertMyIntervention,
} from '@/src/features/incidents/presentation/redux/incidentSlice';
import {
  IncidentResponse,
  ResponderStatus,
} from '@/src/features/incidents/models/IncidentModels';
import PlannedRouteController from '@/src/features/map/services/PlannedRouteController';

export const useIncidents = () => {
  const dispatch = useAppDispatch();
  const {
    myIncidents,
    myInterventions,
    nearbyIncidents,
    selectedIncident,
    incidentResponders,
    isLoading,
    isCreating,
    error,
  } = useAppSelector((state) => state.incidents);

  const deviceCoords = useAppSelector((state) => state.geolocation.deviceCoords);
  const user = useAppSelector((state) => state.auth.user);
  const isResponder = user?.roles?.includes('RESPONDER') ?? false;
  const activeRouteIncidentId = useAppSelector(
    (state) => state.missionRoute.activeIncidentId
  );

  /**
   * Create an emergency incident (SOS or custom description) using GPS
   */
  const createIncident = useCallback(
    async (description?: string): Promise<IncidentResponse | null> => {
      dispatch(setCreating(true));
      try {
        let lat = deviceCoords?.latitude;
        let lon = deviceCoords?.longitude;

        // If no coords cached, query GPS
        if (lat === undefined || lon === undefined) {
          const freshCoords = await getActiveLocationProvider().getCurrentPosition();
          lat = freshCoords.latitude;
          lon = freshCoords.longitude;
        }

        const incident = await IncidentApis.createIncident({
          latitude: lat,
          longitude: lon,
          description: description?.trim() || undefined,
        });

        dispatch(addIncident(incident));
        return incident;
      } catch (err: any) {
        const msg =
          err?.response?.data?.message ||
          err?.message ||
          "Impossible de créer l'alerte d'urgence.";
        dispatch(setError(msg));
        return null;
      } finally {
        dispatch(setCreating(false));
      }
    },
    [dispatch, deviceCoords]
  );

  /**
   * Fetch current user's incidents
   */
  const fetchMyIncidents = useCallback(async () => {
    dispatch(setLoading(true));
    try {
      const incidents = await IncidentApis.getMyIncidents();
      dispatch(setMyIncidents(incidents));
    } catch (err: any) {
      dispatch(setError("Impossible de charger vos incidents."));
    } finally {
      dispatch(setLoading(false));
    }
  }, [dispatch]);

  /**
   * Fetch all incidents the responder has participated in
   */
  const fetchMyInterventions = useCallback(async () => {
    dispatch(setLoading(true));
    try {
      const interventions = await IncidentApis.getMyInterventions();
      dispatch(setMyInterventions(interventions));
    } catch (err: any) {
      dispatch(setError("Impossible de charger vos interventions."));
    } finally {
      dispatch(setLoading(false));
    }
  }, [dispatch]);

  /**
   * Fetch active incidents nearby (for responders)
   */
  const fetchNearbyIncidents = useCallback(
    async (radiusKm: number = 10) => {
      dispatch(setLoading(true));
      try {
        let lat = deviceCoords?.latitude;
        let lon = deviceCoords?.longitude;

        if (lat === undefined || lon === undefined) {
          const freshCoords = await getActiveLocationProvider().getCurrentPosition();
          lat = freshCoords.latitude;
          lon = freshCoords.longitude;
        }

        const incidents = await IncidentApis.getNearbyIncidents(lat, lon, radiusKm);
        dispatch(setNearbyIncidents(incidents));
      } catch (err: any) {
        dispatch(setError("Impossible de charger les incidents à proximité."));
      } finally {
        dispatch(setLoading(false));
      }
    },
    [dispatch, deviceCoords]
  );

  /**
   * Fetch a single incident by ID + its responders
   */
  const fetchIncidentDetails = useCallback(
    async (incidentId: string) => {
      dispatch(setLoading(true));
      try {
        const [incident, responders] = await Promise.all([
          IncidentApis.getIncidentById(incidentId),
          IncidentApis.getIncidentResponders(incidentId).catch(() => []),
        ]);
        dispatch(setSelectedIncident(incident));
        dispatch(setIncidentResponders({ incidentId, responders }));
      } catch (err: any) {
        const statusCode = err?.response?.status ?? err?.code;
        if (statusCode !== 403) {
          dispatch(setError("Impossible de charger les détails de l'incident."));
        }
      } finally {
        dispatch(setLoading(false));
      }
    },
    [dispatch]
  );

  /**
   * Responder: Accept an incident
   */
  const acceptIncident = useCallback(
    async (incidentId: string) => {
      dispatch(setLoading(true));
      try {
        const responder = await IncidentApis.acceptIncident(incidentId);
        // Refresh incident detail
        const updated = await IncidentApis.getIncidentById(incidentId);
        const updatedWithStatus: IncidentResponse = {
          ...updated,
          myResponderStatus: responder.status,
        };
        dispatch(updateIncidentInLists(updatedWithStatus));
        dispatch(upsertMyIntervention(updatedWithStatus));
        // Add responder to local responder list without duplicates
        const currentList = incidentResponders[incidentId] || [];
        const exists = currentList.some((r) => r.responderId === responder.responderId);
        dispatch(
          setIncidentResponders({
            incidentId,
            responders: exists
              ? currentList.map((r) =>
                  r.responderId === responder.responderId ? responder : r
                )
              : [...currentList, responder],
          })
        );

        // Compute initial Mapbox driving route from responder's position to the incident
        const hasFreshCoords =
          deviceCoords &&
          Date.now() - (deviceCoords.timestamp ?? 0) < 30_000;
        void PlannedRouteController.calculateForMission(
          dispatch,
          {
            incidentId: updatedWithStatus.id,
            latitude: updatedWithStatus.latitude,
            longitude: updatedWithStatus.longitude,
          },
          {
            origin: hasFreshCoords
              ? {
                  latitude: deviceCoords.latitude,
                  longitude: deviceCoords.longitude,
                }
              : null,
            forceFreshPosition: !hasFreshCoords,
            force: true,
          }
        );

        return true;
      } catch (err: any) {
        dispatch(setError("Impossible d'accepter l'incident."));
        return false;
      } finally {
        dispatch(setLoading(false));
      }
    },
    [dispatch, incidentResponders, deviceCoords]
  );

  /**
   * Responder: Decline an incident
   */
  const declineIncident = useCallback(
    async (incidentId: string) => {
      try {
        await IncidentApis.declineIncident(incidentId);
        dispatch(removeNearbyIncident(incidentId));
        return true;
      } catch (err: any) {
        dispatch(setError("Impossible de refuser l'incident."));
        return false;
      }
    },
    [dispatch]
  );

  /**
   * Responder: Update status (EN_ROUTE, ARRIVED, WITHDRAWN)
   */
  const updateStatus = useCallback(
    async (incidentId: string, status: ResponderStatus) => {
      dispatch(setLoading(true));
      try {
        const updatedResponder = await IncidentApis.updateResponderStatus(incidentId, {
          status,
        });
        const currentList = incidentResponders[incidentId] || [];
        dispatch(
          setIncidentResponders({
            incidentId,
            responders: currentList.map((r) =>
              r.responderId === updatedResponder.responderId ? updatedResponder : r
            ),
          })
        );
        const refreshedIncident = await IncidentApis.getIncidentById(incidentId).catch(
          () => null
        );
        if (refreshedIncident) {
          const withStatus: IncidentResponse = {
            ...refreshedIncident,
            myResponderStatus: updatedResponder.status,
          };
          dispatch(updateIncidentInLists(withStatus));
          dispatch(upsertMyIntervention(withStatus));
        } else if (selectedIncident?.id === incidentId) {
          const withStatus: IncidentResponse = {
            ...selectedIncident,
            myResponderStatus: updatedResponder.status,
          };
          dispatch(updateIncidentInLists(withStatus));
          dispatch(upsertMyIntervention(withStatus));
        }

        if (
          (status === 'ARRIVED' || status === 'WITHDRAWN') &&
          activeRouteIncidentId === incidentId
        ) {
          PlannedRouteController.reset(dispatch);
        }

        return true;
      } catch (err: any) {
        dispatch(setError("Impossible de mettre à jour le statut."));
        return false;
      } finally {
        dispatch(setLoading(false));
      }
    },
    [dispatch, incidentResponders, selectedIncident, activeRouteIncidentId]
  );

  /**
   * Resolve an incident (creator or responder)
   */
  const resolveIncident = useCallback(
    async (incidentId: string) => {
      dispatch(setLoading(true));
      try {
        const updated = await IncidentApis.resolveIncident(incidentId);
        dispatch(updateIncidentInLists(updated));
        if (activeRouteIncidentId === incidentId) {
          PlannedRouteController.reset(dispatch);
        }
        return true;
      } catch (err: any) {
        dispatch(setError("Impossible de clôturer l'incident."));
        return false;
      } finally {
        dispatch(setLoading(false));
      }
    },
    [dispatch, activeRouteIncidentId]
  );

  /**
   * Cancel an incident (creator or admin)
   */
  const cancelIncident = useCallback(
    async (incidentId: string) => {
      dispatch(setLoading(true));
      try {
        const updated = await IncidentApis.cancelIncident(incidentId);
        dispatch(updateIncidentInLists(updated));
        if (activeRouteIncidentId === incidentId) {
          PlannedRouteController.reset(dispatch);
        }
        return true;
      } catch (err: any) {
        dispatch(setError("Impossible d'annuler l'incident."));
        return false;
      } finally {
        dispatch(setLoading(false));
      }
    },
    [dispatch, activeRouteIncidentId]
  );

  return {
    myIncidents,
    myInterventions,
    nearbyIncidents,
    selectedIncident,
    incidentResponders,
    isLoading,
    isCreating,
    error,
    isResponder,
    createIncident,
    fetchMyIncidents,
    fetchMyInterventions,
    fetchNearbyIncidents,
    fetchIncidentDetails,
    acceptIncident,
    declineIncident,
    updateStatus,
    resolveIncident,
    cancelIncident,
  };
};

export default useIncidents;
