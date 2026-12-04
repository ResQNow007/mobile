import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import ToastService from '@/src/core/components/ToastService';
import type {
  DirectionsResult,
  LatLonCoordinate,
} from '@/src/features/map/models/DirectionsModels';
import {
  formatRouteDistance,
  formatRouteDuration,
} from '@/src/features/map/utils/routeGeometryUtils';
import DemoMovementSimulator from '@/src/features/demo/services/DemoMovementSimulator';
import {
  DEMO_SPEED_OPTIONS,
  setDemoEmitIntervalMs,
  setDemoRouteSummary,
  setDemoSpeedKmh,
} from '@/src/features/demo/presentation/redux/demoSlice';
import { useLocation } from '@/src/features/geolocation/hooks/useLocation';
import DemoRoutePickerModal from './DemoRoutePickerModal';

const EMIT_INTERVAL_OPTIONS_MS = [5_000, 10_000, 15_000, 30_000] as const;

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  line: '#E6E8EC',
  soft: '#F8F9FB',
  chip: '#F3F4F6',
  ok: '#1F9D6B',
  warn: '#D98A00',
  blue: '#2563EB',
};

export interface DemoMoveConfigModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function DemoMoveConfigModal({
  visible,
  onClose,
}: DemoMoveConfigModalProps) {
  const dispatch = useAppDispatch();
  const demo = useAppSelector((state) => state.demo);
  const { startTracking } = useLocation();
  const [isRoutePickerOpen, setIsRoutePickerOpen] = useState(false);

  const initialDemoPosition: LatLonCoordinate = demo.initialPosition ?? {
    latitude: 48.8566,
    longitude: 2.3522,
  };
  const currentStartPosition: LatLonCoordinate =
    demo.currentPosition ?? initialDemoPosition;

  const hasRoute = demo.routeCoordinatesCount >= 2;
  const isRunning = demo.simulationStatus === 'RUNNING';
  const isPaused = demo.simulationStatus === 'PAUSED';
  const isActive = isRunning || isPaused;

  const estimatedDurationSec =
    demo.routeDistanceMeters > 0
      ? demo.routeDistanceMeters / ((demo.speedKmh * 1000) / 3600)
      : 0;

  const progressRatio =
    demo.totalDistanceMeters > 0
      ? Math.min(1, demo.traveledDistanceMeters / demo.totalDistanceMeters)
      : 0;

  const handleSelectSpeed = (speedKmh: number) => {
    dispatch(setDemoSpeedKmh(speedKmh));
    DemoMovementSimulator.setSpeedKmh(speedKmh);
  };

  const handleSelectEmitInterval = (intervalMs: number) => {
    dispatch(setDemoEmitIntervalMs(intervalMs));
    DemoMovementSimulator.setEmitIntervalMs(intervalMs);
  };

  const handleConfirmRoute = (result: {
    startPosition: LatLonCoordinate;
    waypoints: LatLonCoordinate[];
    directions: DirectionsResult;
  }) => {
    DemoMovementSimulator.loadRoute(result.directions.geometry);
    DemoMovementSimulator.setSpeedKmh(demo.speedKmh);
    DemoMovementSimulator.setEmitIntervalMs(demo.emitIntervalMs);
    dispatch(
      setDemoRouteSummary({
        waypoints: result.waypoints,
        distanceMeters: result.directions.distanceMeters,
        durationSeconds: result.directions.durationSeconds,
        coordinatesCount: result.directions.geometry.coordinates.length,
      })
    );
    setIsRoutePickerOpen(false);
    ToastService.success('Itinéraire routier calculé.');
  };

  const handleStart = async () => {
    if (!hasRoute || !DemoMovementSimulator.getRouteGeometry()) {
      ToastService.error("Veuillez d'abord configurer un itinéraire.");
      return;
    }

    try {
      await startTracking(demo.emitIntervalMs);
      DemoMovementSimulator.setSpeedKmh(demo.speedKmh);
      DemoMovementSimulator.setEmitIntervalMs(demo.emitIntervalMs);
      DemoMovementSimulator.start();
      ToastService.info(`Simulation démarrée à ${demo.speedKmh} km/h.`);
      onClose();
    } catch (err: any) {
      ToastService.error(err?.message || 'Impossible de démarrer la simulation.');
    }
  };

  const handlePause = () => {
    DemoMovementSimulator.pause();
    ToastService.info('Simulation mise en pause.');
  };

  const handleResume = async () => {
    await startTracking(demo.emitIntervalMs);
    DemoMovementSimulator.resume();
    ToastService.info('Simulation reprise.');
    onClose();
  };

  const handleStop = () => {
    DemoMovementSimulator.stop();
    ToastService.info('Simulation arrêtée. Position simulée conservée.');
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>Déplacement simulé</Text>
            <Text style={styles.subtitle}>
              Configurez l&apos;itinéraire et la vitesse du secouriste en mode DEMO.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
          >
            <Ionicons name="close" size={22} color={COLORS.ink} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Statut en cours */}
          {isActive || demo.simulationStatus === 'COMPLETED' ? (
            <View style={styles.statusCard}>
              <View style={styles.statusTopRow}>
                <View style={styles.statusBadge}>
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor: isRunning
                          ? COLORS.ok
                          : isPaused
                            ? COLORS.warn
                            : COLORS.blue,
                      },
                    ]}
                  />
                  <Text style={styles.statusLabel}>
                    {isRunning
                      ? 'Simulation en cours'
                      : isPaused
                        ? 'Simulation en pause'
                        : 'Destination atteinte'}
                  </Text>
                </View>
                <Text style={styles.statusPercent}>
                  {Math.round(progressRatio * 100)}%
                </Text>
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.round(progressRatio * 100)}%` },
                  ]}
                />
              </View>

              <Text style={styles.statusMeta}>
                {formatRouteDistance(demo.traveledDistanceMeters)} /{' '}
                {formatRouteDistance(demo.totalDistanceMeters)} · {demo.speedKmh} km/h
              </Text>
            </View>
          ) : null}

          {/* Section Itinéraire */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Itinéraire</Text>
            <Text style={styles.sectionDesc}>
              Tracez un parcours routier depuis votre position initiale avec des étapes
              optionnelles et une destination.
            </Text>

            {hasRoute ? (
              <View style={styles.routeSummaryBox}>
                <View style={styles.routeSummaryRow}>
                  <Ionicons name="git-branch-outline" size={18} color={COLORS.blue} />
                  <Text style={styles.routeSummaryMain}>
                    {formatRouteDistance(demo.routeDistanceMeters)} · ~
                    {formatRouteDuration(estimatedDurationSec)} à {demo.speedKmh} km/h
                  </Text>
                </View>
                <Text style={styles.routeSummarySub}>
                  {demo.waypoints.length} point{demo.waypoints.length > 1 ? 's' : ''}{' '}
                  sélectionné{demo.waypoints.length > 1 ? 's' : ''} (
                  {Math.max(0, demo.waypoints.length - 1)} étape
                  {demo.waypoints.length - 1 > 1 ? 's' : ''} + arrivée) ·{' '}
                  {demo.routeCoordinatesCount} sommets GeoJSON
                </Text>
              </View>
            ) : (
              <View style={styles.emptyRouteBox}>
                <Ionicons name="map-outline" size={18} color={COLORS.muted} />
                <Text style={styles.emptyRouteText}>
                  Aucun itinéraire configuré pour le moment.
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.routeBtn}
              onPress={() => setIsRoutePickerOpen(true)}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <Ionicons name="map" size={18} color="#FFFFFF" />
              <Text style={styles.routeBtnText}>
                {hasRoute ? "Modifier l'itinéraire" : 'Choisir un itinéraire'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Section Vitesse */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Vitesse de déplacement</Text>
            <Text style={styles.sectionDesc}>
              La vitesse sélectionnée contrôle la progression réelle sur la route.
            </Text>
            <View style={styles.chipsGrid}>
              {DEMO_SPEED_OPTIONS.map((speed) => {
                const selected = demo.speedKmh === speed;
                return (
                  <TouchableOpacity
                    key={speed}
                    style={[styles.optionChip, selected && styles.optionChipActive]}
                    onPress={() => handleSelectSpeed(speed)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.optionChipText,
                        selected && styles.optionChipTextActive,
                      ]}
                    >
                      {speed} km/h
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Section Fréquence d'émission */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Fréquence d&apos;envoi GPS</Text>
            <Text style={styles.sectionDesc}>
              Intervalle de publication vers le backend (15 s par défaut).
            </Text>
            <View style={styles.chipsGrid}>
              {EMIT_INTERVAL_OPTIONS_MS.map((intervalMs) => {
                const selected = demo.emitIntervalMs === intervalMs;
                return (
                  <TouchableOpacity
                    key={intervalMs}
                    style={[styles.optionChip, selected && styles.optionChipActive]}
                    onPress={() => handleSelectEmitInterval(intervalMs)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.optionChipText,
                        selected && styles.optionChipTextActive,
                      ]}
                    >
                      {intervalMs / 1000} s
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Contrôles */}
          <View style={styles.controlsCard}>
            {!isActive ? (
              <TouchableOpacity
                style={[styles.startBtn, !hasRoute && styles.btnDisabled]}
                onPress={handleStart}
                disabled={!hasRoute}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                <Ionicons name="play" size={20} color="#FFFFFF" />
                <Text style={styles.startBtnText}>
                  {demo.simulationStatus === 'COMPLETED'
                    ? 'Relancer la simulation'
                    : 'Démarrer la simulation'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.activeControlsRow}>
                {isRunning ? (
                  <TouchableOpacity
                    style={styles.pauseBtn}
                    onPress={handlePause}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="pause" size={18} color={COLORS.ink} />
                    <Text style={styles.pauseBtnText}>Mettre en pause</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.resumeBtn}
                    onPress={handleResume}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="play" size={18} color="#FFFFFF" />
                    <Text style={styles.resumeBtnText}>Reprendre</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.stopBtn}
                  onPress={handleStop}
                  activeOpacity={0.8}
                >
                  <Ionicons name="stop" size={18} color={COLORS.signal} />
                  <Text style={styles.stopBtnText}>Arrêter</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>

        <DemoRoutePickerModal
          visible={isRoutePickerOpen}
          startPosition={currentStartPosition}
          initialDemoPosition={initialDemoPosition}
          initialWaypoints={demo.waypoints}
          onCancel={() => setIsRoutePickerOpen(false)}
          onConfirm={handleConfirmRoute}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
    gap: 12,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.ink,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 13,
    color: COLORS.muted,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  statusCard: {
    backgroundColor: COLORS.soft,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 16,
    gap: 10,
  },
  statusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  statusLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  statusPercent: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.blue,
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.line,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.blue,
    borderRadius: 4,
  },
  statusMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  sectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 16,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  sectionDesc: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.muted,
  },
  routeSummaryBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  routeSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  routeSummaryMain: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  routeSummarySub: {
    fontSize: 12,
    color: COLORS.muted,
  },
  emptyRouteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.soft,
    borderRadius: 12,
    padding: 12,
  },
  emptyRouteText: {
    fontSize: 13,
    color: COLORS.muted,
  },
  routeBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: COLORS.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  routeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  chipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  optionChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.chip,
  },
  optionChipActive: {
    backgroundColor: COLORS.ink,
  },
  optionChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.muted,
  },
  optionChipTextActive: {
    color: '#FFFFFF',
  },
  controlsCard: {
    gap: 10,
    paddingTop: 4,
  },
  startBtn: {
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.signal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  activeControlsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pauseBtn: {
    flex: 1.4,
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.chip,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pauseBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  resumeBtn: {
    flex: 1.4,
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.ok,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  resumeBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  stopBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#FDECEE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  stopBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.signal,
  },
});
