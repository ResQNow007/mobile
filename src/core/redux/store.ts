import AuthSlicer from "@/src/features/authentification/presentation/redux/slicer";
import geolocationReducer from "@/src/features/geolocation/presentation/redux/geolocationSlice";
import incidentReducer from "@/src/features/incidents/presentation/redux/incidentSlice";
import { configureStore } from "@reduxjs/toolkit";

export const store = configureStore({
   reducer: {
      auth: AuthSlicer,
      geolocation: geolocationReducer,
      incidents: incidentReducer,
   },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;