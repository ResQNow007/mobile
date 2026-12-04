import AuthSlicer from "@/src/features/authentification/presentation/redux/slicer";
import demoReducer from "@/src/features/demo/presentation/redux/demoSlice";
import geolocationReducer from "@/src/features/geolocation/presentation/redux/geolocationSlice";
import incidentReducer from "@/src/features/incidents/presentation/redux/incidentSlice";
import missionRouteReducer from "@/src/features/map/presentation/redux/missionRouteSlice";
import rescueZoneReducer from "@/src/features/rescueZones/presentation/redux/rescueZoneSlice";
import { configureStore } from "@reduxjs/toolkit";

export const store = configureStore({
   reducer: {
      auth: AuthSlicer,
      demo: demoReducer,
      geolocation: geolocationReducer,
      incidents: incidentReducer,
      missionRoute: missionRouteReducer,
      rescueZones: rescueZoneReducer,
   },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;