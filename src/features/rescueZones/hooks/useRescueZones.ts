import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import RescueZoneApis from '../apis/RescueZoneApis';
import {
  CreateRescueZoneRequest,
  RescueZoneResponse,
  RiskLevel,
  UpdateRescueZoneRequest,
} from '../models/RescueZoneModels';
import {
  setError,
  setLoading,
  setSaving,
  setZones,
  upsertZone,
} from '../presentation/redux/rescueZoneSlice';
import ToastService from '@/src/core/components/ToastService';

export function useRescueZones() {
  const dispatch = useAppDispatch();
  const { zones, isLoading, isSaving, error } = useAppSelector(
    (state) => state.rescueZones
  );

  const fetchZones = useCallback(
    async (params?: { active?: boolean; riskLevel?: RiskLevel; silent?: boolean }) => {
      if (!params?.silent) {
        dispatch(setLoading(true));
      }
      try {
        const data = await RescueZoneApis.getZones({
          active: params?.active,
          riskLevel: params?.riskLevel,
        });
        dispatch(setZones(data));
        return data;
      } catch (err: any) {
        const message =
          err?.message || 'Impossible de charger les zones de secours.';
        dispatch(setError(message));
        if (!params?.silent) {
          ToastService.error(message);
        }
        return [];
      } finally {
        if (!params?.silent) {
          dispatch(setLoading(false));
        }
      }
    },
    [dispatch]
  );

  const createZone = useCallback(
    async (payload: CreateRescueZoneRequest): Promise<RescueZoneResponse | null> => {
      dispatch(setSaving(true));
      try {
        const created = await RescueZoneApis.createZone(payload);
        dispatch(upsertZone(created));
        ToastService.success(`Zone « ${created.name} » créée avec succès.`);
        return created;
      } catch (err: any) {
        const message = err?.message || 'Impossible de créer la zone.';
        dispatch(setError(message));
        ToastService.error(message);
        return null;
      } finally {
        dispatch(setSaving(false));
      }
    },
    [dispatch]
  );

  const updateZone = useCallback(
    async (
      zoneId: string,
      payload: UpdateRescueZoneRequest
    ): Promise<RescueZoneResponse | null> => {
      dispatch(setSaving(true));
      try {
        const updated = await RescueZoneApis.updateZone(zoneId, payload);
        dispatch(upsertZone(updated));
        ToastService.success(`Zone « ${updated.name} » mise à jour.`);
        return updated;
      } catch (err: any) {
        const message = err?.message || 'Impossible de modifier la zone.';
        dispatch(setError(message));
        ToastService.error(message);
        return null;
      } finally {
        dispatch(setSaving(false));
      }
    },
    [dispatch]
  );

  const deactivateZone = useCallback(
    async (zoneId: string): Promise<RescueZoneResponse | null> => {
      dispatch(setSaving(true));
      try {
        const updated = await RescueZoneApis.deactivateZone(zoneId);
        dispatch(upsertZone(updated));
        ToastService.success(`Zone « ${updated.name} » désactivée.`);
        return updated;
      } catch (err: any) {
        const message = err?.message || 'Impossible de désactiver la zone.';
        dispatch(setError(message));
        ToastService.error(message);
        return null;
      } finally {
        dispatch(setSaving(false));
      }
    },
    [dispatch]
  );

  const activateZone = useCallback(
    async (zoneId: string): Promise<RescueZoneResponse | null> => {
      dispatch(setSaving(true));
      try {
        const updated = await RescueZoneApis.activateZone(zoneId);
        dispatch(upsertZone(updated));
        ToastService.success(`Zone « ${updated.name} » réactivée.`);
        return updated;
      } catch (err: any) {
        const message = err?.message || 'Impossible de réactiver la zone.';
        dispatch(setError(message));
        ToastService.error(message);
        return null;
      } finally {
        dispatch(setSaving(false));
      }
    },
    [dispatch]
  );

  return {
    zones,
    isLoading,
    isSaving,
    error,
    fetchZones,
    createZone,
    updateZone,
    deactivateZone,
    activateZone,
  };
}

export default useRescueZones;
