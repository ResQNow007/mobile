import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import IncidentApis from '@/src/features/incidents/apis/IncidentApis';
import LocationService from '@/src/features/geolocation/services/LocationService';
import {
  addIncident,
  removeNearbyIncident,
  setCreating,
  setError,
  setIncidentResponders,
  setLoading,
  setMyIncidents,
  setNearbyIncidents,
  setSelectedIncident,
  updateIncidentInLists,
} from '@/src/features/incidents/presentation/redux/incidentSlice';
import {
  IncidentResponse,
  ResponderStatus,
} from '@/src/features/incidents/models/IncidentModels';

export const useIncidents = () => {
  const dispatch = useAppDispatch();
  const {
    myIncidents,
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
          const freshCoords = await LocationService.getCurrentPosition();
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
          const freshCoords = await LocationService.getCurrentPosition();
          lat = freshCoords.latitude;
          lon = freshCoords.longitude;
        }

        const incidents = await IncidentApis.getNearbyIncidents(lat, lon, radiusKm);
        dispatch(setNearbyIncidents(incidents));
      } catch (err: any) {
        dispatch(setError("Impossible de charger les incidents à proximité."));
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
        dispatch(setError("Impossible de charger les détails de l'incident."));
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
        dispatch(updateIncidentInLists(updated));
        // Add responder to local responder list
        const currentList = incidentResponders[incidentId] || [];
        dispatch(
          setIncidentResponders({
            incidentId,
            responders: [...currentList, responder],
          })
        );
        return true;
      } catch (err: any) {
        dispatch(setError("Impossible d'accepter l'incident."));
        return false;
      }
    },
    [dispatch, incidentResponders]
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
              r.id === updatedResponder.id ? updatedResponder : r
            ),
          })
        );
        return true;
      } catch (err: any) {
        dispatch(setError("Impossible de mettre à jour le statut."));
        return false;
      }
    },
    [dispatch, incidentResponders]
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
        return true;
      } catch (err: any) {
        dispatch(setError("Impossible de clôturer l'incident."));
        return false;
      }
    },
    [dispatch]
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
        return true;
      } catch (err: any) {
        dispatch(setError("Impossible d'annuler l'incident."));
        return false;
      }
    },
    [dispatch]
  );

  return {
    myIncidents,
    nearbyIncidents,
    selectedIncident,
    incidentResponders,
    isLoading,
    isCreating,
    error,
    isResponder,
    createIncident,
    fetchMyIncidents,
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
