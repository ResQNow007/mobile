import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppSelector } from '@/src/core/redux/hooks';
import useLocation from '@/src/features/geolocation/hooks/useLocation';
import useResponderAvailability from '@/src/features/geolocation/hooks/useResponderAvailability';
import useIncidents from '@/src/features/incidents/hooks/useIncidents';
import IncidentApis from '@/src/features/incidents/apis/IncidentApis';
import LocationApis from '@/src/features/geolocation/apis/LocationApis';
import ToastService from '@/src/core/components/ToastService';
import CreateIncidentModal from '@/src/features/incidents/presentation/components/CreateIncidentModal';
import NearbyRespondersModal from '@/src/features/geolocation/presentation/components/NearbyRespondersModal';
import DemoMovementSimulator from '@/src/features/demo/services/DemoMovementSimulator';

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  line: '#E6E8EC',
  ok: '#1F9D6B',
  warn: '#D98A00',
};

const RING_COUNT = 3;
const RING_SIZE = 240;
const RING_DURATION = 3200;

type SosButtonProps = {
  active: boolean; // position connue : les ondes se propagent
  busy: boolean;
  onPress: () => void;
};

/**
 * Bouton SOS entouré des ondes de localisation (même motif que l'accueil
 * d'authentification). Les ondes ne bougent que si la position est connue.
 */
function SosButton({ active, busy, onPress }: SosButtonProps) {
  const rings = useRef(
    Array.from({ length: RING_COUNT }, () => new Animated.Value(0)),
  ).current;

  useEffect(() => {
    let cancelled = false;
    let animations: Animated.CompositeAnimation[] = [];

    rings.forEach((value) => value.setValue(0));
    if (!active) return;

    AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (cancelled || reduceMotion) return;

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
  }, [active, rings]);

  return (
    <View style={styles.sosArea}>
      {rings.map((value, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          style={[
            styles.ring,
            {
              opacity: value.interpolate({
                inputRange: [0, 0.15, 1],
                outputRange: [0, 0.45, 0],
              }),
              transform: [
                {
                  scale: value.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.65, 1.35],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
      <TouchableOpacity
        style={[styles.sosButton, busy && styles.sosButtonBusy]}
        onPress={onPress}
        disabled={busy}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Lancer une alerte d'urgence"
      >
        {busy ? (
          <ActivityIndicator size="large" color={COLORS.signal} />
        ) : (
          <Text style={styles.sosButtonText}>SOS</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

type ActionRowProps = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  description: string;
  onPress: () => void;
};

function ActionRow({ icon, title, description, onPress }: ActionRowProps) {
  return (
    <TouchableOpacity
      style={styles.actionRow}
      onPress={onPress}
      activeOpacity={0.6}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={24} color={COLORS.ink} />
      <View style={styles.actionText}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionDesc}>{description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
    </TouchableOpacity>
  );
}

export default function HomeScreen() {
  const user = useAppSelector((state) => state.auth.user);
  const demoMode = useAppSelector((state) => state.demo.mode);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isNearbyModalOpen, setIsNearbyModalOpen] = useState(false);

  const {
    permissionGranted,
    deviceCoords,
    isLoading: locationLoading,
    error: locationError,
    requestPermission,
    fetchCurrentPosition,
    startTracking,
    stopTracking,
    isTracking,
    setActiveMissionIncidentId,
  } = useLocation();

  const { isResponder, isAvailable, isUpdating, toggleAvailability } =
    useResponderAvailability();

  const { createIncident, nearbyIncidents, incidentResponders, isCreating } = useIncidents();

  // Request permission and fetch position on mount or when location mode changes
  useEffect(() => {
    (async () => {
      const granted = await requestPermission();
      if (granted) {
        await fetchCurrentPosition();
      }
      if (isResponder && isAvailable) {
        await startTracking(15_000);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoMode]);

  // Attach active mission incidentId for responder GPS stream when participating in an IN_PROGRESS incident
  useEffect(() => {
    if (!isResponder || !user?.id) {
      setActiveMissionIncidentId(undefined);
      return;
    }
    const activeMission = nearbyIncidents.find((inc) => {
      if (inc.status !== 'IN_PROGRESS') return false;
      const list = incidentResponders[inc.id] || [];
      return list.some(
        (r) => r.responderId === user.id && r.status !== 'WITHDRAWN'
      );
    });
    setActiveMissionIncidentId(activeMission?.id);
  }, [isResponder, user?.id, nearbyIncidents, incidentResponders, setActiveMissionIncidentId]);

  // Auto-start tracking and publish fresh GPS position when responder becomes available
  useEffect(() => {
    if (isResponder && isAvailable) {
      fetchCurrentPosition();
      if (!isTracking) {
        startTracking(15_000);
      }
    } else if (
      !isAvailable &&
      isTracking &&
      !(demoMode === 'DEMO' && DemoMovementSimulator.isActive())
    ) {
      stopTracking();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAvailable, isResponder, demoMode]);

  const handleQuickSOS = async () => {
    if (permissionGranted === false) {
      Alert.alert(
        'GPS requis',
        "Activez la localisation dans les paramètres de votre appareil pour utiliser l'alerte d'urgence."
      );
      return;
    }

    Alert.alert(
      "Lancer l'alerte SOS ?",
      "Votre position GPS exacte sera transmise immédiatement aux secours et secouristes les plus proches.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Préciser l'urgence",
          onPress: () => setIsCreateModalOpen(true),
        },
        {
          text: "Envoyer l'alerte",
          style: "destructive",
          onPress: async () => {
            const result = await createIncident("URGENCE SOS IMMÉDIATE");
            if (result) {
              let dispatchNotice = "Recherche de secouristes à proximité en cours.";
              try {
                const tracking = await IncidentApis.getIncidentTracking(result.id);
                if (tracking.dispatchStatus === 'NO_RESPONDERS_FOUND') {
                  const nearby = await LocationApis.getNearbyResponders(
                    result.latitude,
                    result.longitude,
                    { radiusKm: 10, progressive: false }
                  ).catch(() => null);
                  const availableOthers = (nearby?.responders || []).filter(
                    (r) => r.responderId !== result.userId
                  );
                  if (availableOthers.length > 0) {
                    dispatchNotice = `${availableOthers.length} secouriste${
                      availableOthers.length > 1 ? 's' : ''
                    } disponible${
                      availableOthers.length > 1 ? 's' : ''
                    } à proximité dans un rayon de 10 km.`;
                  } else {
                    dispatchNotice =
                      "Aucun secouriste disponible n'a encore été localisé dans un rayon de 10 km.";
                  }
                }
              } catch {
                // Keep neutral status message
              }
              Alert.alert(
                "Alerte enregistrée",
                `Votre signalement #${result.id.slice(0, 8)} a été enregistré.\n${dispatchNotice}\n\nConsultez l'onglet Incidents pour suivre l'évolution.`
              );
            } else {
              ToastService.error("Impossible de créer l'alerte d'urgence.");
            }
          },
        },
      ]
    );
  };

  const firstName = user?.fullName?.trim().split(' ')[0];
  const busy = locationLoading || isCreating;

  const gps =
    permissionGranted === false
      ? { label: 'GPS désactivé', color: COLORS.signal }
      : demoMode === 'DEMO'
        ? { label: 'GPS DEMO', color: COLORS.ok }
        : deviceCoords
          ? { label: 'GPS actif', color: COLORS.ok }
          : { label: 'Localisation…', color: COLORS.warn };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      {/* Hero : salutation, état du GPS et bouton SOS */}
      <View style={styles.hero}>
        <View style={styles.topBar}>
          <Text style={styles.greeting} numberOfLines={1}>
            {firstName ? `Bonjour, ${firstName}` : 'Bonjour'}
          </Text>
          <View style={styles.gpsChip}>
            <View style={[styles.gpsDot, { backgroundColor: gps.color }]} />
            <Text style={styles.gpsText}>{gps.label}</Text>
          </View>
        </View>

        <SosButton active={!!deviceCoords} busy={busy} onPress={handleQuickSOS} />

        <Text style={styles.sosCaption}>
          {isCreating
            ? "Transmission de l'alerte…"
            : "Appuyez pour alerter les secours"}
        </Text>
        <Text style={styles.sosSubCaption}>
          Votre position est transmise automatiquement.
        </Text>
      </View>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {isResponder && (
            <>
              <View style={styles.availabilityRow}>
                <View style={styles.actionText}>
                  <Text style={styles.actionTitle}>Disponibilité secouriste</Text>
                  <Text style={styles.actionDesc}>
                    {isAvailable
                      ? 'Vous recevez les alertes à proximité'
                      : 'Activez pour recevoir les alertes'}
                  </Text>
                </View>
                {isUpdating ? (
                  <ActivityIndicator size="small" color={COLORS.muted} />
                ) : (
                  <Switch
                    value={!!isAvailable}
                    onValueChange={() => toggleAvailability()}
                    trackColor={{ false: '#D9DCE1', true: COLORS.ok }}
                    thumbColor="#FFFFFF"
                    ios_backgroundColor="#D9DCE1"
                    accessibilityLabel="Disponibilité secouriste"
                  />
                )}
              </View>
              <View style={styles.divider} />
            </>
          )}

          <ActionRow
            icon="warning-outline"
            title="Signaler un incident"
            description="Accident, malaise ou danger"
            onPress={() => setIsCreateModalOpen(true)}
          />
          <View style={styles.divider} />
          <ActionRow
            icon="navigate-outline"
            title="Secouristes proches"
            description="Disponibles à proximité"
            onPress={() => setIsNearbyModalOpen(true)}
          />

          {deviceCoords && (
            <>
              <View style={styles.divider} />
              <View style={styles.block}>
                <Text style={styles.blockLabel}>Votre position</Text>
                <Text style={styles.coords}>
                  {deviceCoords.latitude.toFixed(5)}, {deviceCoords.longitude.toFixed(5)}
                </Text>
                <Text style={styles.blockHint}>
                  Précision : {deviceCoords.accuracy.toFixed(0)} m
                </Text>
              </View>
            </>
          )}
        </ScrollView>
      </View>

      {/* Incident Creation Modal */}
      <CreateIncidentModal
        visible={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={async (description) => {
          const res = await createIncident(description);
          if (res) {
            Alert.alert(
              "Alerte transmise",
              `Votre incident #${res.id.slice(0, 8)} a été créé avec succès.`
            );
            return true;
          }
          ToastService.error("Impossible de créer l'alerte d'urgence.");
          return false;
        }}
        isSubmitting={isCreating}
      />

      {/* Nearby Responders Modal */}
      <NearbyRespondersModal
        visible={isNearbyModalOpen}
        onClose={() => setIsNearbyModalOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.signal,
  },

  // Hero
  hero: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 28,
    overflow: 'hidden',
  },
  topBar: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  greeting: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  gpsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  gpsDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  gpsText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
  },

  // Bouton SOS
  sosArea: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  ring: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  sosButton: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosButtonBusy: {
    opacity: 0.85,
  },
  sosButtonText: {
    fontSize: 46,
    fontWeight: '800',
    letterSpacing: 1,
    color: COLORS.signal,
  },
  sosCaption: {
    marginTop: 4,
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  sosSubCaption: {
    marginTop: 4,
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
  },

  // Feuille blanche
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 32,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.line,
  },

  // Lignes d'action
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 18,
  },
  actionText: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
  },
  actionDesc: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.muted,
  },

  // Position
  block: {
    paddingVertical: 18,
  },
  blockLabel: {
    fontSize: 13,
    color: COLORS.muted,
    marginBottom: 4,
  },
  coords: {
    fontSize: 17,
    fontWeight: '600',
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  blockHint: {
    marginTop: 4,
    fontSize: 13,
    color: COLORS.muted,
  },

  // Disponibilité
  availabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 18,
  },
});