import type { LocationCoordinates } from '../models/LocationModels';

export interface LocationSubscriptionHandle {
  remove: () => void;
}

/**
 * Interchangeable location source consumed by useLocation and geolocation services.
 */
export interface LocationProvider {
  readonly mode: 'NORMAL' | 'DEMO';
  requestPermission(): Promise<boolean>;
  hasPermission(): Promise<boolean>;
  getCurrentPosition(): Promise<LocationCoordinates>;
  watchPosition(
    onUpdate: (coords: LocationCoordinates) => void,
    intervalMs?: number
  ): Promise<LocationSubscriptionHandle>;
}
