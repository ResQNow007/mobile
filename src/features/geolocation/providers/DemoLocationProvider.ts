import DemoConfigurationService from '@/src/features/demo/services/DemoConfigurationService';
import DemoMovementSimulator, {
  DEMO_SIMULATED_ACCURACY_METERS,
} from '@/src/features/demo/services/DemoMovementSimulator';
import type { LocationCoordinates } from '../models/LocationModels';
import type { LocationProvider, LocationSubscriptionHandle } from './LocationProvider';

/**
 * Simulated location provider used exclusively when DEMO mode is active.
 * Never accesses expo-location or OS location permissions.
 */
class DemoLocationProvider implements LocationProvider {
  readonly mode = 'DEMO' as const;

  async requestPermission(): Promise<boolean> {
    return true;
  }

  async hasPermission(): Promise<boolean> {
    return true;
  }

  async getCurrentPosition(): Promise<LocationCoordinates> {
    const simulated = DemoMovementSimulator.getCurrentPosition();
    if (simulated) {
      return simulated;
    }

    const initial = DemoConfigurationService.getInitialDemoPosition();
    if (!initial) {
      throw new Error('DEMO_INITIAL_POSITION_NOT_CONFIGURED');
    }

    DemoMovementSimulator.setAnchorPosition(initial);
    return {
      latitude: initial.latitude,
      longitude: initial.longitude,
      accuracy: DEMO_SIMULATED_ACCURACY_METERS,
      timestamp: Date.now(),
    };
  }

  async watchPosition(
    onUpdate: (coords: LocationCoordinates) => void,
    intervalMs?: number
  ): Promise<LocationSubscriptionHandle> {
    if (typeof intervalMs === 'number' && intervalMs >= 1_000) {
      DemoMovementSimulator.setEmitIntervalMs(intervalMs);
    }

    const unsubscribe = DemoMovementSimulator.subscribeBackendPositions(onUpdate);
    return {
      remove: () => {
        unsubscribe();
      },
    };
  }
}

export default new DemoLocationProvider();
