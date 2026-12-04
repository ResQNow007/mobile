import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  GeoJsonPolygon,
  RescueZoneResponse,
  RiskLevel,
} from '../../models/RescueZoneModels';

export interface ZoneFormDraft {
  mode: 'CREATE' | 'EDIT';
  editingZoneId?: string;
  name: string;
  riskLevel: RiskLevel;
  description: string;
  geometry: GeoJsonPolygon | null;
  isPickingOnMap: boolean;
  shouldReopenForm: boolean;
}

export interface RescueZoneState {
  zones: RescueZoneResponse[];
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  zoneDraft: ZoneFormDraft | null;
  focusedZoneId: string | null;
}

const initialState: RescueZoneState = {
  zones: [],
  isLoading: false,
  isSaving: false,
  error: null,
  zoneDraft: null,
  focusedZoneId: null,
};

const rescueZoneSlice = createSlice({
  name: 'rescueZones',
  initialState,
  reducers: {
    setZones: (state, action: PayloadAction<RescueZoneResponse[]>) => {
      state.zones = action.payload;
      state.isLoading = false;
      state.error = null;
    },
    upsertZone: (state, action: PayloadAction<RescueZoneResponse>) => {
      const incoming = action.payload;
      const idx = state.zones.findIndex((z) => z.id === incoming.id);
      if (idx === -1) {
        state.zones = [incoming, ...state.zones];
      } else {
        state.zones[idx] = incoming;
      }
      state.isSaving = false;
      state.error = null;
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setSaving: (state, action: PayloadAction<boolean>) => {
      state.isSaving = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
      state.isLoading = false;
      state.isSaving = false;
    },
    startMapPolygonPicker: (
      state,
      action: PayloadAction<{
        mode: 'CREATE' | 'EDIT';
        editingZoneId?: string;
        name: string;
        riskLevel: RiskLevel;
        description: string;
        geometry: GeoJsonPolygon | null;
      }>
    ) => {
      state.zoneDraft = {
        ...action.payload,
        isPickingOnMap: true,
        shouldReopenForm: false,
      };
    },
    confirmMapPolygonPicker: (state, action: PayloadAction<GeoJsonPolygon>) => {
      if (state.zoneDraft) {
        state.zoneDraft.geometry = action.payload;
        state.zoneDraft.isPickingOnMap = false;
        state.zoneDraft.shouldReopenForm = true;
      }
    },
    cancelMapPolygonPicker: (state) => {
      if (state.zoneDraft) {
        state.zoneDraft.isPickingOnMap = false;
        state.zoneDraft.shouldReopenForm = true;
      }
    },
    acknowledgeReopenForm: (state) => {
      if (state.zoneDraft) {
        state.zoneDraft.shouldReopenForm = false;
      }
    },
    clearZoneDraft: (state) => {
      state.zoneDraft = null;
    },
    setFocusedZoneId: (state, action: PayloadAction<string | null>) => {
      state.focusedZoneId = action.payload;
    },
    resetRescueZones: () => initialState,
  },
});

export const {
  setZones,
  upsertZone,
  setLoading,
  setSaving,
  setError,
  startMapPolygonPicker,
  confirmMapPolygonPicker,
  cancelMapPolygonPicker,
  acknowledgeReopenForm,
  clearZoneDraft,
  setFocusedZoneId,
  resetRescueZones,
} = rescueZoneSlice.actions;

export default rescueZoneSlice.reducer;
