import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { logout } from '@/src/features/authentification/presentation/redux/slicer';
import { PlannedRoute } from '../../models/DirectionsModels';

export const DEFAULT_DEVIATION_THRESHOLD_METERS = 75;
export const RECALCULATION_COOLDOWN_MS = 15_000;

export interface MissionRouteState {
  plannedRoute: PlannedRoute | null;
  activeIncidentId: string | null;
  isCalculating: boolean;
  error: string | null;
  deviationThresholdMeters: number;
  lastCalculatedAtMs: number | null;
}

const initialState: MissionRouteState = {
  plannedRoute: null,
  activeIncidentId: null,
  isCalculating: false,
  error: null,
  deviationThresholdMeters: DEFAULT_DEVIATION_THRESHOLD_METERS,
  lastCalculatedAtMs: null,
};

const missionRouteSlice = createSlice({
  name: 'missionRoute',
  initialState,
  reducers: {
    startRouteCalculation: (state, action: PayloadAction<string>) => {
      const incidentId = action.payload;
      if (state.activeIncidentId && state.activeIncidentId !== incidentId) {
        state.plannedRoute = null;
      }
      state.activeIncidentId = incidentId;
      state.isCalculating = true;
      state.error = null;
    },
    setPlannedRouteSuccess: (state, action: PayloadAction<PlannedRoute>) => {
      const route = action.payload;
      if (state.activeIncidentId && state.activeIncidentId !== route.incidentId) {
        return;
      }
      state.activeIncidentId = route.incidentId;
      state.plannedRoute = route;
      state.isCalculating = false;
      state.error = null;
      state.lastCalculatedAtMs = Date.now();
    },
    setPlannedRouteError: (
      state,
      action: PayloadAction<{ incidentId: string; error: string }>
    ) => {
      if (state.activeIncidentId && state.activeIncidentId !== action.payload.incidentId) {
        return;
      }
      state.isCalculating = false;
      state.error = action.payload.error;
    },
    setDeviationThresholdMeters: (state, action: PayloadAction<number>) => {
      if (Number.isFinite(action.payload) && action.payload >= 20) {
        state.deviationThresholdMeters = Math.round(action.payload);
      }
    },
    clearPlannedRoute: (state) => {
      state.plannedRoute = null;
      state.activeIncidentId = null;
      state.isCalculating = false;
      state.error = null;
      state.lastCalculatedAtMs = null;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(logout, () => initialState);
  },
});

export const {
  startRouteCalculation,
  setPlannedRouteSuccess,
  setPlannedRouteError,
  setDeviationThresholdMeters,
  clearPlannedRoute,
} = missionRouteSlice.actions;

export default missionRouteSlice.reducer;
