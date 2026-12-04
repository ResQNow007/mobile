import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import STORAGE_KEYS from '@/src/core/constants/storageKeys';
import type { LatLonCoordinate } from '@/src/features/map/models/DirectionsModels';

export type LocationMode = 'NORMAL' | 'DEMO';

export interface DemoConfiguration {
  hasConfigured: boolean;
  mode: LocationMode;
  initialPosition: LatLonCoordinate | null;
}

const DEFAULT_DEMO_CONFIGURATION: DemoConfiguration = {
  hasConfigured: false,
  mode: 'NORMAL',
  initialPosition: null,
};

let memoryFallbackStore: Record<string, string> = {};

function isValidLatLon(value: unknown): value is LatLonCoordinate {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.latitude === 'number' &&
    Number.isFinite(candidate.latitude) &&
    candidate.latitude >= -90 &&
    candidate.latitude <= 90 &&
    typeof candidate.longitude === 'number' &&
    Number.isFinite(candidate.longitude) &&
    candidate.longitude >= -180 &&
    candidate.longitude <= 180
  );
}

/**
 * Persists and caches the user's location mode (DEMO vs NORMAL) and initial DEMO position.
 */
class DemoConfigurationService {
  private cachedConfig: DemoConfiguration = { ...DEFAULT_DEMO_CONFIGURATION };
  private isLoaded = false;
  private loadPromise: Promise<DemoConfiguration> | null = null;

  private async readRaw(): Promise<string | null> {
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          return window.localStorage.getItem(STORAGE_KEYS.demoConfig);
        }
      } catch {
        // Fallback to memory
      }
      return memoryFallbackStore[STORAGE_KEYS.demoConfig] ?? null;
    }
    return await SecureStore.getItemAsync(STORAGE_KEYS.demoConfig);
  }

  private async writeRaw(value: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(STORAGE_KEYS.demoConfig, value);
          return;
        }
      } catch {
        // Fallback to memory
      }
      memoryFallbackStore[STORAGE_KEYS.demoConfig] = value;
      return;
    }
    await SecureStore.setItemAsync(STORAGE_KEYS.demoConfig, value);
  }

  async load(): Promise<DemoConfiguration> {
    if (this.isLoaded) {
      return { ...this.cachedConfig };
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.loadPromise = (async () => {
      try {
        const raw = await this.readRaw();
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<DemoConfiguration>;
          const mode: LocationMode = parsed.mode === 'DEMO' ? 'DEMO' : 'NORMAL';
          const initialPosition = isValidLatLon(parsed.initialPosition)
            ? {
                latitude: parsed.initialPosition.latitude,
                longitude: parsed.initialPosition.longitude,
              }
            : null;
          const hasConfigured =
            Boolean(parsed.hasConfigured) &&
            (mode === 'NORMAL' || initialPosition !== null);

          this.cachedConfig = {
            hasConfigured,
            mode: mode === 'DEMO' && initialPosition === null ? 'NORMAL' : mode,
            initialPosition,
          };
        }
      } catch (err) {
        console.warn('[DemoConfigurationService] Failed to load config:', err);
        this.cachedConfig = { ...DEFAULT_DEMO_CONFIGURATION };
      } finally {
        this.isLoaded = true;
        this.loadPromise = null;
      }
      return { ...this.cachedConfig };
    })();

    return this.loadPromise;
  }

  getConfig(): DemoConfiguration {
    return { ...this.cachedConfig };
  }

  isDemoMode(): boolean {
    return this.cachedConfig.mode === 'DEMO' && this.cachedConfig.initialPosition !== null;
  }

  getInitialDemoPosition(): LatLonCoordinate | null {
    return this.cachedConfig.initialPosition
      ? { ...this.cachedConfig.initialPosition }
      : null;
  }

  async saveConfig(nextConfig: DemoConfiguration): Promise<DemoConfiguration> {
    const normalized: DemoConfiguration = {
      hasConfigured: nextConfig.hasConfigured,
      mode: nextConfig.mode,
      initialPosition: nextConfig.initialPosition
        ? {
            latitude: nextConfig.initialPosition.latitude,
            longitude: nextConfig.initialPosition.longitude,
          }
        : null,
    };

    if (normalized.mode === 'DEMO' && !normalized.initialPosition) {
      throw new Error('Une position initiale est requise pour activer le mode DEMO.');
    }

    this.cachedConfig = normalized;
    this.isLoaded = true;
    await this.writeRaw(JSON.stringify(normalized));
    return { ...normalized };
  }

  async enableNormalMode(): Promise<DemoConfiguration> {
    return this.saveConfig({
      hasConfigured: true,
      mode: 'NORMAL',
      initialPosition: this.cachedConfig.initialPosition,
    });
  }

  async enableDemoMode(initialPosition: LatLonCoordinate): Promise<DemoConfiguration> {
    return this.saveConfig({
      hasConfigured: true,
      mode: 'DEMO',
      initialPosition,
    });
  }
}

export default new DemoConfigurationService();
