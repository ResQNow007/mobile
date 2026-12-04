import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAppSelector } from "../redux/hooks";
import SplashScreen from "@/src/features/authentification/presentation/screens/SplashScreen";
import AuthBootstrapService from "@/src/features/authentification/services/AuthBoostrapService";
import DemoModeSetupContent from "@/src/features/demo/presentation/components/DemoModeSetupContent";
import AppTab from "./navigators/AppTab";
import AuthStack from "./navigators/AuthStack";

function OfflineBootstrapScreen() {
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.card}>
        <Ionicons name="cloud-offline-outline" size={44} color="#D72638" />
        <Text style={styles.title}>Connexion indisponible</Text>
        <Text style={styles.body}>
          Impossible de vérifier votre session auprès du serveur ResQNow. Vérifiez votre accès
          réseau puis réessayez.
        </Text>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => AuthBootstrapService.startBootstrap()}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryBtnText}>Réessayer</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => AuthBootstrapService.performLogout()}
          activeOpacity={0.7}
        >
          <Text style={styles.secondaryBtnText}>Se déconnecter</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

export default function Router() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const isBootstrapping = useAppSelector((state) => state.auth.isBootstrapping);
  const isOfflineUnavailable = useAppSelector(
    (state) => state.auth.isOfflineUnavailable
  );
  const isDemoHydrated = useAppSelector((state) => state.demo.isHydrated);
  const hasConfiguredDemo = useAppSelector((state) => state.demo.hasConfigured);

  if (isBootstrapping || !isDemoHydrated) {
    return <SplashScreen message="Démarrage de ResQNow..." />;
  }

  if (isAuthenticated) {
    if (!hasConfiguredDemo) {
      return <DemoModeSetupContent />;
    }
    return <AppTab />;
  }

  if (isOfflineUnavailable) {
    return <OfflineBootstrapScreen />;
  }

  return <AuthStack />;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
  },
  title: {
    marginTop: 14,
    fontSize: 20,
    fontWeight: "800",
    color: "#16181D",
    textAlign: "center",
  },
  body: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: "#596070",
    textAlign: "center",
  },
  primaryBtn: {
    marginTop: 22,
    width: "100%",
    height: 48,
    borderRadius: 12,
    backgroundColor: "#D72638",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryBtn: {
    marginTop: 12,
    width: "100%",
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E8EC",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    color: "#16181D",
    fontSize: 14,
    fontWeight: "600",
  },
});
