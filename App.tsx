import React, { useEffect } from "react";
import { Provider } from "react-redux";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { store } from "./src/core/redux/store";
import { useAppSelector } from "./src/core/redux/hooks";
import { APP_ROUTES } from "./src/core/constants/appRoutes";
import Navigation, { navigateToTab } from "./src/core/navigation";
import AuthBootstrapService from "./src/features/authentification/services/AuthBoostrapService";
import PushNotificationService from "./src/features/notifications/services/PushNotificationService";
import { setPendingDeepLinkIncidentId } from "./src/features/incidents/presentation/redux/incidentSlice";
import DemoConfigurationService from "./src/features/demo/services/DemoConfigurationService";
import DemoMovementSimulator, {
  DEMO_SIMULATED_ACCURACY_METERS,
} from "./src/features/demo/services/DemoMovementSimulator";
import {
  hydrateDemoConfig,
  syncSimulatorSnapshot,
} from "./src/features/demo/presentation/redux/demoSlice";
import { setDeviceCoords } from "./src/features/geolocation/presentation/redux/geolocationSlice";
import ToastService from "./src/core/components/ToastService";

function PushNotificationManager() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);

  useEffect(() => {
    PushNotificationService.initializeForegroundHandler();

    const detach = PushNotificationService.attachListeners((data) => {
      if (!store.getState().auth.isAuthenticated) {
        return;
      }

      const rawIncidentId =
        typeof data?.incidentId === "string"
          ? data.incidentId
          : typeof data?.incident_id === "string"
            ? data.incident_id
            : null;

      if (rawIncidentId) {
        store.dispatch(setPendingDeepLinkIncidentId(rawIncidentId));
        navigateToTab(APP_ROUTES.main.incidents);
        return;
      }

      const targetScreen = typeof data?.screen === "string" ? data.screen : null;
      if (targetScreen === "Map") {
        navigateToTab(APP_ROUTES.main.map);
      } else {
        navigateToTab(APP_ROUTES.main.incidents);
      }
    });

    return detach;
  }, []);

  useEffect(() => {
    PushNotificationService.setSyncEnabled(isAuthenticated);
    if (!isAuthenticated) {
      return;
    }

    PushNotificationService.registerForPushNotifications()
      .then((status) => {
        if (status.token) {
          console.log("[App] Device push token:", status.token);
        }
      })
      .catch((err) => {
        console.warn("[App] Error registering push notifications:", err);
      });
  }, [isAuthenticated]);

  return null;
}

function DemoSimulationManager() {
  useEffect(() => {
    DemoConfigurationService.load()
      .then((config) => {
        if (config.mode === "DEMO" && config.initialPosition) {
          DemoMovementSimulator.setAnchorPosition(config.initialPosition);
        }
        store.dispatch(hydrateDemoConfig(config));
      })
      .catch((err) => {
        console.warn("[App] Error loading demo configuration:", err);
      });

    const unsubscribeSnapshots = DemoMovementSimulator.subscribeSnapshots((snapshot) => {
      store.dispatch(syncSimulatorSnapshot(snapshot));
      if (snapshot.status === "RUNNING" && snapshot.currentPosition) {
        store.dispatch(
          setDeviceCoords({
            latitude: snapshot.currentPosition.latitude,
            longitude: snapshot.currentPosition.longitude,
            accuracy: DEMO_SIMULATED_ACCURACY_METERS,
            timestamp: Date.now(),
          })
        );
      }
    });

    const unsubscribeCompletion = DemoMovementSimulator.subscribeCompletion(() => {
      ToastService.success("Destination atteinte ! Simulation terminée.");
    });

    return () => {
      unsubscribeSnapshots();
      unsubscribeCompletion();
    };
  }, []);

  return null;
}

export default function App() {
  useEffect(() => {
    AuthBootstrapService.startBootstrap().catch((err) => {
      console.warn("[App] Error bootstrapping auth:", err);
    });
  }, []);

  return (
    <Provider store={store}>
      <SafeAreaProvider>
        <DemoSimulationManager />
        <PushNotificationManager />
        <Navigation />
        <Toast />
      </SafeAreaProvider>
    </Provider>
  );
}
