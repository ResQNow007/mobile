import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { LatLonCoordinate } from '@/src/features/map/models/DirectionsModels';
import type { DemoConfiguration, LocationMode } from '../../services/DemoConfigurationService';

export type SimulationStatus = 'IDLE' | 'RUNNING' | 'PAUSED' | 'COMPLETED';

export const DEMO_SPEED_OPTIONS = [20, 30, 40, 50, 60, 80] as const;
export const DEFAULT_DEMO_SPEED_KMH = 40;
export const DEFAULT_DEMO_EMIT_INTERVAL_MS = 15_000;

export interface DemoState {
  isHydrated: boolean;
  hasConfigured: boolean;
  mode: LocationMode;
  initialPosition: LatLonCoordinate | null;
  simulationStatus: SimulationStatus;
  speedKmh: number;
  emitIntervalMs: number;
  totalDistanceMeters: number;
  traveledDistanceMeters: number;
  currentPosition: LatLonCoordinate | null;
  waypoints: LatLonCoordinate[];
  routeDistanceMeters: number;
  routeDurationSeconds: number;
  routeCoordinatesCount: number;
}

const initialState: DemoState = {
  isHydrated: false,
  hasConfigured: false,
  mode: 'NORMAL',
  initialPosition: null,
  simulationStatus: 'IDLE',
  speedKmh: DEFAULT_DEMO_SPEED_KMH,
  emitIntervalMs: DEFAULT_DEMO_EMIT_INTERVAL_MS,
  totalDistanceMeters: 0,
  traveledDistanceMeters: 0,
  currentPosition: null,
  waypoints: [],
  routeDistanceMeters: 0,
  routeDurationSeconds: 0,
  routeCoordinatesCount: 0,
};

const demoSlice = createSlice({
  name: 'demo',
  initialState,
  reducers: {
    hydrateDemoConfig: (state, action: PayloadAction<DemoConfiguration>) => {
      state.isHydrated = true;
      state.hasConfigured = action.payload.hasConfigured;
      state.mode = action.payload.mode;
      state.initialPosition = action.payload.initialPosition;
      if (action.payload.mode === 'DEMO' && action.payload.initialPosition && !state.currentPosition) {
        state.currentPosition = action.payload.initialPosition;
      }
    },
    setDemoConfiguration: (state, action: PayloadAction<DemoConfiguration>) => {
      state.isHydrated = true;
      state.hasConfigured = action.payload.hasConfigured;
      state.mode = action.payload.mode;
      state.initialPosition = action.payload.initialPosition;
      if (action.payload.mode === 'DEMO') {
        state.currentPosition = action.payload.initialPosition;
      } else {
        state.currentPosition = null;
        state.simulationStatus = 'IDLE';
        state.totalDistanceMeters = 0;
        state.traveledDistanceMeters = 0;
        state.waypoints = [];
        state.routeDistanceMeters = 0;
        state.routeDurationSeconds = 0;
        state.routeCoordinatesCount = 0;
      }
    },
    setDemoSpeedKmh: (state, action: PayloadAction<number>) => {
      state.speedKmh = action.payload;
    },
    setDemoEmitIntervalMs: (state, action: PayloadAction<number>) => {
      state.emitIntervalMs = action.payload;
    },
    setDemoRouteSummary: (
      state,
      action: PayloadAction<{
        waypoints: LatLonCoordinate[];
        distanceMeters: number;
        durationSeconds: number;
        coordinatesCount: number;
      }>
    ) => {
      state.waypoints = action.payload.waypoints;
      state.routeDistanceMeters = action.payload.distanceMeters;
      state.routeDurationSeconds = action.payload.durationSeconds;
      state.routeCoordinatesCount = action.payload.coordinatesCount;
    },
    clearDemoRouteSummary: (state) => {
      state.waypoints = [];
      state.routeDistanceMeters = 0;
      state.routeDurationSeconds = 0;
      state.routeCoordinatesCount = 0;
    },
    syncSimulatorSnapshot: (
      state,
      action: PayloadAction<{
        status: SimulationStatus;
        speedKmh: number;
        emitIntervalMs: number;
        totalDistanceMeters: number;
        traveledDistanceMeters: number;
        currentPosition: LatLonCoordinate | null;
      }>
    ) => {
      state.simulationStatus = action.payload.status;
      state.speedKmh = action.payload.speedKmh;
      state.emitIntervalMs = action.payload.emitIntervalMs;
      state.totalDistanceMeters = action.payload.totalDistanceMeters;
      state.traveledDistanceMeters = action.payload.traveledDistanceMeters;
      state.currentPosition = action.payload.currentPosition;
    },
  },
});

export const {
  hydrateDemoConfig,
  setDemoConfiguration,
  setDemoSpeedKmh,
  setDemoEmitIntervalMs,
  setDemoRouteSummary,
  clearDemoRouteSummary,
  syncSimulatorSnapshot,
} = demoSlice.actions;

export default demoSlice.reducer;
