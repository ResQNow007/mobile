import DemoConfigurationService from '@/src/features/demo/services/DemoConfigurationService';
import DemoLocationProvider from './DemoLocationProvider';
import RealLocationProvider from './RealLocationProvider';
import type { LocationProvider } from './LocationProvider';

/**
 * Resolves the active LocationProvider based on the persisted DEMO/NORMAL configuration.
 */
export function getActiveLocationProvider(): LocationProvider {
  return DemoConfigurationService.isDemoMode()
    ? DemoLocationProvider
    : RealLocationProvider;
}
