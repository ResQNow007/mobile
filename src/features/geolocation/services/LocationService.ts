import * as Location from 'expo-location';
import { LocationCoordinates } from '../models/LocationModels';

/**
 * Service responsible for interacting with the device GPS hardware.
 * Handles permissions and coordinate retrieval via expo-location.
 */
class LocationService {
  /**
   * Request foreground location permission from the user.
   * Returns true if granted, false otherwise.
   */
  async requestPermission(): Promise<boolean> {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === 'granted';
  }

  /**
   * Check if foreground location permission is already granted.
   */
  async hasPermission(): Promise<boolean> {
    const { status } = await Location.getForegroundPermissionsAsync();
    return status === 'granted';
  }

  /**
   * Get the device's current GPS coordinates.
   * Throws if permission is not granted.
   */
  async getCurrentPosition(): Promise<LocationCoordinates> {
    const hasPermission = await this.hasPermission();
    if (!hasPermission) {
      const granted = await this.requestPermission();
      if (!granted) {
        throw new Error('LOCATION_PERMISSION_DENIED');
      }
    }

    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy: location.coords.accuracy ?? 0,
      altitude: location.coords.altitude,
      heading: location.coords.heading,
      speed: location.coords.speed,
      timestamp: location.timestamp,
    };
  }

  /**
   * Subscribe to location updates in the foreground.
   * Returns a cleanup function to stop watching.
   */
  async watchPosition(
    onUpdate: (coords: LocationCoordinates) => void,
    intervalMs: number = 10_000
  ): Promise<Location.LocationSubscription> {
    const hasPermission = await this.hasPermission();
    if (!hasPermission) {
      const granted = await this.requestPermission();
      if (!granted) {
        throw new Error('LOCATION_PERMISSION_DENIED');
      }
    }

    return await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: intervalMs,
        distanceInterval: 10, // 10 meters minimum movement
      },
      (location) => {
        onUpdate({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          accuracy: location.coords.accuracy ?? 0,
          altitude: location.coords.altitude,
          heading: location.coords.heading,
          speed: location.coords.speed,
          timestamp: location.timestamp,
        });
      }
    );
  }
}

export default new LocationService();
