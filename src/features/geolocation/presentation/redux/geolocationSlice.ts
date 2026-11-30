import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { LocationCoordinates, LocationResponse, AvailabilityResponse } from '../../models/LocationModels';

export interface GeolocationState {
  /** Permission granted by the device OS */
  permissionGranted: boolean | null;
  /** Current device GPS coordinates (local) */
  deviceCoords: LocationCoordinates | null;
  /** Last position saved on the backend */
  serverLocation: LocationResponse | null;
  /** Whether the GPS watcher is active */
  isTracking: boolean;
  /** Responder availability (only for RESPONDER role) */
  availability: AvailabilityResponse | null;
  /** Loading state for async operations */
  isLoading: boolean;
  /** Last error message */
  error: string | null;
}

const initialState: GeolocationState = {
  permissionGranted: null,
  deviceCoords: null,
  serverLocation: null,
  isTracking: false,
  availability: null,
  isLoading: false,
  error: null,
};

const geolocationSlice = createSlice({
  name: 'geolocation',
  initialState,
  reducers: {
    setPermission: (state, action: PayloadAction<boolean>) => {
      state.permissionGranted = action.payload;
    },
    setDeviceCoords: (state, action: PayloadAction<LocationCoordinates>) => {
      state.deviceCoords = action.payload;
      state.error = null;
    },
    setServerLocation: (state, action: PayloadAction<LocationResponse>) => {
      state.serverLocation = action.payload;
    },
    setTracking: (state, action: PayloadAction<boolean>) => {
      state.isTracking = action.payload;
    },
    setAvailability: (state, action: PayloadAction<AvailabilityResponse>) => {
      state.availability = action.payload;
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
      state.isLoading = false;
    },
    resetGeolocation: () => initialState,
  },
});

export const {
  setPermission,
  setDeviceCoords,
  setServerLocation,
  setTracking,
  setAvailability,
  setLoading,
  setError,
  resetGeolocation,
} = geolocationSlice.actions;

export default geolocationSlice.reducer;
