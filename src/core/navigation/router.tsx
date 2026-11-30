import React from "react";
import { useAppSelector } from "../redux/hooks";
import SplashScreen from "@/src/features/authentification/presentation/screens/SplashScreen";
import AppTab from "./navigators/AppTab";
import AuthStack from "./navigators/AuthStack";

export default function Router() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const isBootstrapping = useAppSelector((state) => state.auth.isBootstrapping);

  if (isBootstrapping) {
    return <SplashScreen message="Démarrage de ResQNow..." />;
  }

  if (isAuthenticated) {
    return <AppTab />;
  }

  return <AuthStack />;
}
