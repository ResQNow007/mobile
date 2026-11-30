import React, { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { APP_ROUTES } from '@/src/core/constants/appRoutes';

const COLORS = {
  signal: '#D72638', // rouge d'alerte, uniquement sur le hero
  ink: '#16181D',
  muted: '#596070',
  line: '#E6E8EC',
  sheet: '#FFFFFF',
};

const RING_COUNT = 3;
const RING_SIZE = 280;
const RING_DURATION = 3200;

/**
 * Ondes qui partent de la position de l'utilisateur.
 * C'est le seul élément animé de l'écran.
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

const STEPS = [
  { icon: 'flash-outline', label: 'Alertez en un geste' },
  { icon: 'navigate-outline', label: 'Votre position part avec l’alerte' },
  { icon: 'time-outline', label: 'Suivez l’arrivée des secours en direct' },
] as const;

export default function WelcomeScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      <View style={[styles.hero, { paddingTop: insets.top + 16 }]}>
        <View style={styles.brandRow}>
          <Ionicons name="add-circle" size={24} color="#FFFFFF" />
          <Text style={styles.brand}>ResQNow</Text>
        </View>
        <View style={styles.heroCenter}>
          <LocationPulse />
        </View>
      </View>

      <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <Text style={styles.headline}>Les secours savent où vous êtes.</Text>

        <View style={styles.steps}>
          {STEPS.map((step) => (
            <View key={step.label} style={styles.step}>
              <Ionicons name={step.icon} size={20} color={COLORS.ink} />
              <Text style={styles.stepLabel}>{step.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => navigation.navigate(APP_ROUTES.auth.register)}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Text style={styles.primaryButtonText}>Créer un compte</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => navigation.navigate(APP_ROUTES.auth.login)}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryButtonText}>Se connecter</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.signal,
  },

  // Hero
  hero: {
    flex: 1,
    paddingHorizontal: 24,
    overflow: 'hidden',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brand: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  heroCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 24,
  },
  pulse: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  pin: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Sheet
  sheet: {
    backgroundColor: COLORS.sheet,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  headline: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.8,
  },
  steps: {
    marginTop: 24,
    gap: 14,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepLabel: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.muted,
  },

  // Actions
  actions: {
    marginTop: 32,
    gap: 10,
  },
  primaryButton: {
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    height: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: COLORS.ink,
    fontSize: 16,
    fontWeight: '600',
  },
});