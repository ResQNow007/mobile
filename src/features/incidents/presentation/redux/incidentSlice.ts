import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  IncidentResponderResponse,
  IncidentResponse,
} from '../../models/IncidentModels';

export interface IncidentState {
  myIncidents: IncidentResponse[];
  nearbyIncidents: IncidentResponse[];
  selectedIncident: IncidentResponse | null;
  incidentResponders: Record<string, IncidentResponderResponse[]>;
  isLoading: boolean;
  isCreating: boolean;
  error: string | null;
}

const initialState: IncidentState = {
  myIncidents: [],
  nearbyIncidents: [],
  selectedIncident: null,
  incidentResponders: {},
  isLoading: false,
  isCreating: false,
  error: null,
};

const incidentSlice = createSlice({
  name: 'incidents',
  initialState,
  reducers: {
    setMyIncidents: (state, action: PayloadAction<IncidentResponse[]>) => {
      state.myIncidents = action.payload;
      state.isLoading = false;
      state.error = null;
    },
    setNearbyIncidents: (state, action: PayloadAction<IncidentResponse[]>) => {
      state.nearbyIncidents = action.payload;
      state.isLoading = false;
      state.error = null;
    },
    setSelectedIncident: (state, action: PayloadAction<IncidentResponse | null>) => {
      state.selectedIncident = action.payload;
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
      state.myIncidents = state.myIncidents.map((i) => (i.id === updated.id ? updated : i));
      state.nearbyIncidents = state.nearbyIncidents.map((i) => (i.id === updated.id ? updated : i));
      if (state.selectedIncident?.id === updated.id) {
        state.selectedIncident = updated;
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
  setNearbyIncidents,
  setSelectedIncident,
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
