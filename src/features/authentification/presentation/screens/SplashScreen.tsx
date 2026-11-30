import React, { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

interface SplashScreenProps {
  message?: string;
}

const COLORS = {
  signal: "#D72638",
};

const RING_COUNT = 3;
const RING_SIZE = 280;
const RING_DURATION = 3200;

/**
 * Même motif que sur l'écran d'accueil : des ondes qui partent d'une position.
 * Ici, elles servent aussi d'indicateur de chargement.
 * Si tu l'utilises sur plusieurs écrans, extrais-le dans un composant partagé.
 */
function LocationPulse() {
  const rings = useRef(
    Array.from({ length: RING_COUNT }, () => new Animated.Value(0)),
  ).current;

  useEffect(() => {
    let cancelled = false;
    let animations: Animated.CompositeAnimation[] = [];

    AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (cancelled) return;

      if (reduceMotion) {
        rings.forEach((value, i) => value.setValue(0.3 + i * 0.25));
        return;
      }

      animations = rings.map((value, i) =>
        Animated.sequence([
          Animated.delay((i * RING_DURATION) / RING_COUNT),
          Animated.loop(
            Animated.timing(value, {
              toValue: 1,
              duration: RING_DURATION,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ),
        ]),
      );
      animations.forEach((a) => a.start());
    });

    return () => {
      cancelled = true;
      animations.forEach((a) => a.stop());
    };
  }, [rings]);

  return (
    <View style={styles.pulse} pointerEvents="none">
      {rings.map((value, i) => (
        <Animated.View
          key={i}
          style={[
            styles.ring,
            {
              opacity: value.interpolate({
                inputRange: [0, 0.15, 1],
                outputRange: [0, 0.5, 0],
              }),
              transform: [
                {
                  scale: value.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.3, 1.4],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
      <View style={styles.pin}>
        <Ionicons name="location" size={36} color={COLORS.signal} />
      </View>
    </View>
  );
}

const SplashScreen: React.FC<SplashScreenProps> = ({ message = "Chargement…" }) => {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      <View style={styles.center}>
        <LocationPulse />
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 40 }]}>
        <Text style={styles.wordmark}>ResQNow</Text>
        <Text style={styles.message} accessibilityLiveRegion="polite">
          {message}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.signal,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pulse: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    position: "absolute",
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  pin: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  bottom: {
    alignItems: "center",
    paddingHorizontal: 24,
  },
  wordmark: {
    fontSize: 34,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.8,
  },
  message: {
    marginTop: 8,
    fontSize: 15,
    color: "rgba(255,255,255,0.85)",
    textAlign: "center",
    minHeight: 22,
  },
});

export default SplashScreen;