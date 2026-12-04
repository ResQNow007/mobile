import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  IncidentResponderResponse,
  IncidentResponse,
} from '../../models/IncidentModels';

export interface IncidentState {
  myIncidents: IncidentResponse[];
  myInterventions: IncidentResponse[];
  nearbyIncidents: IncidentResponse[];
  selectedIncident: IncidentResponse | null;
  pendingDeepLinkIncidentId: string | null;
  incidentResponders: Record<string, IncidentResponderResponse[]>;
  isLoading: boolean;
  isCreating: boolean;
  error: string | null;
}

const initialState: IncidentState = {
  myIncidents: [],
  myInterventions: [],
  nearbyIncidents: [],
  selectedIncident: null,
  pendingDeepLinkIncidentId: null,
  incidentResponders: {},
  isLoading: false,
  isCreating: false,
  error: null,
};

const mergeIncidentUpdate = (
  existing: IncidentResponse,
  updated: IncidentResponse
): IncidentResponse => ({
  ...existing,
  ...updated,
  myResponderStatus:
    updated.myResponderStatus !== undefined
      ? updated.myResponderStatus
      : existing.myResponderStatus,
});

const incidentSlice = createSlice({
  name: 'incidents',
  initialState,
  reducers: {
    setMyIncidents: (state, action: PayloadAction<IncidentResponse[]>) => {
      state.myIncidents = action.payload;
      state.isLoading = false;
      state.error = null;
    },
    setMyInterventions: (state, action: PayloadAction<IncidentResponse[]>) => {
      state.myInterventions = action.payload;
      state.isLoading = false;
      state.error = null;
    },
    upsertMyIntervention: (state, action: PayloadAction<IncidentResponse>) => {
      const incoming = action.payload;
      const idx = state.myInterventions.findIndex((i) => i.id === incoming.id);
      if (idx === -1) {
        state.myInterventions = [incoming, ...state.myInterventions];
      } else {
        state.myInterventions[idx] = mergeIncidentUpdate(state.myInterventions[idx], incoming);
      }
    },
    setNearbyIncidents: (state, action: PayloadAction<IncidentResponse[]>) => {
      state.nearbyIncidents = action.payload;
      state.isLoading = false;
      state.error = null;
    },
    setSelectedIncident: (state, action: PayloadAction<IncidentResponse | null>) => {
      state.selectedIncident = action.payload;
    },
    setPendingDeepLinkIncidentId: (state, action: PayloadAction<string | null>) => {
      state.pendingDeepLinkIncidentId = action.payload;
    },
    setIncidentResponders: (
      state,
      action: PayloadAction<{ incidentId: string; responders: IncidentResponderResponse[] }>
    ) => {
      state.incidentResponders[action.payload.incidentId] = action.payload.responders;
    },
    addIncident: (state, action: PayloadAction<IncidentResponse>) => {
      state.myIncidents = [action.payload, ...state.myIncidents];
      state.selectedIncident = action.payload;
      state.isCreating = false;
      state.error = null;
    },
    updateIncidentInLists: (state, action: PayloadAction<IncidentResponse>) => {
      const updated = action.payload;
      state.myIncidents = state.myIncidents.map((i) =>
        i.id === updated.id ? mergeIncidentUpdate(i, updated) : i
      );
      state.myInterventions = state.myInterventions.map((i) =>
        i.id === updated.id ? mergeIncidentUpdate(i, updated) : i
      );
      state.nearbyIncidents = state.nearbyIncidents.map((i) =>
        i.id === updated.id ? mergeIncidentUpdate(i, updated) : i
      );
      if (state.selectedIncident?.id === updated.id) {
        state.selectedIncident = mergeIncidentUpdate(state.selectedIncident, updated);
      }
    },
    removeNearbyIncident: (state, action: PayloadAction<string>) => {
      state.nearbyIncidents = state.nearbyIncidents.filter((i) => i.id !== action.payload);
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setCreating: (state, action: PayloadAction<boolean>) => {
      state.isCreating = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
      state.isLoading = false;
      state.isCreating = false;
    },
    resetIncidents: () => initialState,
  },
});

export const {
  setMyIncidents,
  setMyInterventions,
  upsertMyIntervention,
  setNearbyIncidents,
  setSelectedIncident,
  setPendingDeepLinkIncidentId,
  setIncidentResponders,
  addIncident,
  updateIncidentInLists,
  removeNearbyIncident,
  setLoading,
  setCreating,
  setError,
  resetIncidents,
} = incidentSlice.actions;

export default incidentSlice.reducer;
