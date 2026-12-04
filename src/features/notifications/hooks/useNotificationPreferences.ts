import { useCallback, useEffect, useState } from 'react';
import ToastService from '@/src/core/components/ToastService';
import NotificationApis from '../apis/NotificationApis';
import { NotificationPreferences } from '../models/NotificationModels';

const DEFAULT_PREFERENCES: NotificationPreferences = {
  incident_updates: true,
  dispatch_alerts: true,
  responder_updates: true,
  system_alerts: true,
};

export function useNotificationPreferences() {
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await NotificationApis.getPreferences();
      if (data) {
        setPreferences(data);
      }
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger les préférences de notification.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    NotificationApis.getPreferences()
      .then((data) => {
        if (mounted && data) {
          setPreferences(data);
        }
      })
      .catch((err: any) => {
        if (mounted) {
          setError(err?.message || 'Impossible de charger les préférences de notification.');
        }
      })
      .finally(() => {
        if (mounted) {
          setIsLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  const togglePreference = useCallback(
    async (
      key: 'incident_updates' | 'dispatch_alerts' | 'responder_updates' | 'system_alerts',
      value: boolean,
    ) => {
      const previous = preferences;
      const next: NotificationPreferences = {
        ...preferences,
        [key]: value,
      };
      setPreferences(next);
      setIsSaving(true);

      try {
        const updated = await NotificationApis.updatePreferences({
          incident_updates: next.incident_updates,
          dispatch_alerts: next.dispatch_alerts,
          responder_updates: next.responder_updates,
          system_alerts: next.system_alerts,
        });
        if (updated) {
          setPreferences(updated);
        }
      } catch (err: any) {
        setPreferences(previous);
        ToastService.error(
          err?.message || 'Impossible de mettre à jour les préférences de notification.',
        );
      } finally {
        setIsSaving(false);
      }
    },
    [preferences],
  );

  return {
    preferences,
    isLoading,
    isSaving,
    error,
    refresh,
    togglePreference,
  };
}

export default useNotificationPreferences;
