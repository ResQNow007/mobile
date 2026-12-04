import LocationService from '../services/LocationService';
import type { LocationCoordinates } from '../models/LocationModels';
import type { LocationProvider, LocationSubscriptionHandle } from './LocationProvider';

/**
 * Production GPS provider backed by expo-location via LocationService.
 */
class RealLocationProvider implements LocationProvider {
  readonly mode = 'NORMAL' as const;

  requestPermission(): Promise<boolean> {
    return LocationService.requestPermission();
  }

  hasPermission(): Promise<boolean> {
    return LocationService.hasPermission();
  }

  getCurrentPosition(): Promise<LocationCoordinates> {
    return LocationService.getCurrentPosition();
  }

  watchPosition(
    onUpdate: (coords: LocationCoordinates) => void,
    intervalMs: number = 10_000
  ): Promise<LocationSubscriptionHandle> {
    return LocationService.watchPosition(onUpdate, intervalMs);
  }
}

export default new RealLocationProvider();
