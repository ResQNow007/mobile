import React, { useEffect } from "react";
import { Provider } from "react-redux";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { store } from "./src/core/redux/store";
import Navigation from "./src/core/navigation";
import AuthBootstrapService from "./src/features/authentification/services/AuthBoostrapService";

export default function App() {
  useEffect(() => {
    // Bootstrap auth state (checks tokens, auto-refreshes if needed)
    AuthBootstrapService.startBootstrap().catch((err) => {
      console.warn("[App] Error bootstrapping auth:", err);
    });
  }, []);

  return (
    <Provider store={store}>
      <SafeAreaProvider>
        <Navigation />
        <Toast />
      </SafeAreaProvider>
    </Provider>
  );
}
