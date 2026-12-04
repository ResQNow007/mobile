import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import {
  IncidentResponse,
  IncidentTrackingResponse,
  ResponderStatus,
} from '@/src/features/incidents/models/IncidentModels';
import IncidentApis from '@/src/features/incidents/apis/IncidentApis';
import LocationApis from '@/src/features/geolocation/apis/LocationApis';
import RealtimeService from '@/src/features/incidents/services/RealtimeService';
import useIncidents from '@/src/features/incidents/hooks/useIncidents';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import { RISK_LEVEL_META } from '@/src/features/rescueZones/models/RescueZoneModels';
import { APP_ROUTES } from '@/src/core/constants/appRoutes';
import PlannedRouteController from '@/src/features/map/services/PlannedRouteController';
import {
  formatRouteDistance,
  formatRouteDuration,
} from '@/src/features/map/utils/routeGeometryUtils';

interface IncidentDetailModalProps {
  visible: boolean;
  incident: IncidentResponse | null;
  onClose: () => void;
}

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  line: '#E6E8EC',
  field: '#F3F4F6',
  warn: '#C77700',
  info: '#2563EB',
  ok: '#1F9D6B',
};

const getIncidentStatusMeta = (status: IncidentResponse['status']) => {
  switch (status) {
    case 'SEARCHING':
      return { label: 'En attente de secours', color: COLORS.warn };
    case 'IN_PROGRESS':
      return { label: 'Intervention en cours', color: COLORS.info };
    case 'RESOLVED':
      return { label: 'Résolu', color: COLORS.ok };
    case 'CANCELLED':
      return { label: 'Annulé', color: COLORS.muted };
    default:
      return { label: String(status), color: COLORS.muted };
  }
};

const getResponderStatusMeta = (status: ResponderStatus) => {
  switch (status) {
    case 'ACCEPTED':
      return { label: 'Accepté', color: COLORS.warn };
    case 'EN_ROUTE':
      return { label: 'En route', color: COLORS.info };
    case 'ARRIVED':
      return { label: 'Sur place', color: COLORS.ok };
    case 'WITHDRAWN':
      return { label: 'Désisté', color: COLORS.muted };
    default:
      return { label: String(status), color: COLORS.muted };
  }
};

type InfoRowProps = { label: string; value: string };

function InfoRow({ label, value }: InfoRowProps) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

type ActionButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'text' | 'danger';
  disabled?: boolean;
  loading?: boolean;
};

function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
}: ActionButtonProps) {
  const isPrimary = variant === 'primary';
  return (
    <TouchableOpacity
      style={[
        isPrimary ? styles.primaryBtn : styles.textBtn,
        disabled && styles.btnDisabled,
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={isPrimary ? 0.85 : 0.6}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator
          color={isPrimary ? '#FFFFFF' : variant === 'danger' ? COLORS.signal : COLORS.muted}
          size="small"
        />
      ) : (
        <Text
          style={[
            isPrimary && styles.primaryBtnText,
            variant === 'text' && styles.textBtnText,
            variant === 'danger' && styles.dangerBtnText,
          ]}
        >
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
}

type ModalAction = 'accept' | 'decline' | 'status' | 'resolve' | 'cancel';

export default function IncidentDetailModal({
  visible,
  incident,
  onClose,
}: IncidentDetailModalProps) {
  const navigation = useNavigation<any>();
  const dispatch = useAppDispatch();
  const currentUserId = useAppSelector((state) => state.auth.user?.id);
  const currentUserRoles = useAppSelector((state) => state.auth.user?.roles) || [];
  const plannedRoute = useAppSelector((state) => state.missionRoute.plannedRoute);
  const isCalculatingRoute = useAppSelector((state) => state.missionRoute.isCalculating);
  const routeError = useAppSelector((state) => state.missionRoute.error);
  const activeRouteIncidentId = useAppSelector(
    (state) => state.missionRoute.activeIncidentId
  );
  const isResponderRole = currentUserRoles.includes('RESPONDER');
  const isResponderOrAdmin =
    isResponderRole || currentUserRoles.includes('ADMIN');

  const reduxSelected = useAppSelector((state) => state.incidents.selectedIncident);
  const reduxListMatch = useAppSelector((state) =>
    incident?.id
      ? state.incidents.myIncidents.find((i) => i.id === incident.id) ??
        state.incidents.myInterventions.find((i) => i.id === incident.id) ??
        state.incidents.nearbyIncidents.find((i) => i.id === incident.id)
      : undefined
  );
  const currentIncident =
    (reduxSelected?.id === incident?.id ? reduxSelected : null) ?? reduxListMatch ?? incident;

  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [tracking, setTracking] = useState<IncidentTrackingResponse | null>(null);
  const [liveNearby, setLiveNearby] = useState<{
    incidentId: string;
    count: number | null;
    failed: boolean;
    rateLimited?: boolean;
  } | null>(null);
  const [activeAction, setActiveAction] = useState<ModalAction | null>(null);
  const isRefreshingRef = useRef(false);

  const {
    incidentResponders,
    fetchIncidentDetails,
    acceptIncident,
    declineIncident,
    updateStatus,
    resolveIncident,
    cancelIncident,
  } = useIncidents();

  const targetIncidentId = currentIncident?.id;
  const targetIncidentLat = currentIncident?.latitude;
  const targetIncidentLon = currentIncident?.longitude;
  const targetIncidentStatus = currentIncident?.status;
  const targetIncidentOwnerId = currentIncident?.userId;
  const targetDispatchStatus = currentIncident?.dispatchStatus;

  const refreshIncidentState = useCallback(
    async (isCancelled: () => boolean) => {
      if (!targetIncidentId || isRefreshingRef.current) return;
      isRefreshingRef.current = true;

      try {
        const tasks: Promise<unknown>[] = [fetchIncidentDetails(targetIncidentId)];

        if (
          targetIncidentStatus === 'IN_PROGRESS' ||
          targetDispatchStatus === 'PENDING' ||
          !targetDispatchStatus
        ) {
          tasks.push(
            IncidentApis.getIncidentTracking(targetIncidentId)
              .then((snap) => {
                if (!isCancelled()) setTracking(snap);
              })
              .catch(() => {
                if (!isCancelled()) setTracking(null);
              })
          );
        }

        if (
          targetIncidentStatus === 'SEARCHING' &&
          typeof targetIncidentLat === 'number' &&
          typeof targetIncidentLon === 'number'
        ) {
          tasks.push(
            LocationApis.getNearbyResponders(targetIncidentLat, targetIncidentLon, {
              radiusKm: 10,
              progressive: false,
            })
              .then((res) => {
                if (isCancelled()) return;
                const availableOthers = (res.responders || []).filter(
                  (r) => r.responderId !== targetIncidentOwnerId
                );
                setLiveNearby({
                  incidentId: targetIncidentId,
                  count: availableOthers.length,
                  failed: false,
                  rateLimited: false,
                });
              })
              .catch((err: any) => {
                if (!isCancelled()) {
                  const code = err?.code ?? err?.response?.status;
                  setLiveNearby({
                    incidentId: targetIncidentId,
                    count: null,
                    failed: true,
                    rateLimited: code === 429,
                  });
                }
              })
          );
        }

        await Promise.allSettled(tasks);
      } finally {
        isRefreshingRef.current = false;
      }
    },
    [
      targetIncidentId,
      targetIncidentLat,
      targetIncidentLon,
      targetIncidentStatus,
      targetIncidentOwnerId,
      targetDispatchStatus,
      fetchIncidentDetails,
    ]
  );

  useEffect(() => {
    if (!visible || !targetIncidentId) {
      RealtimeService.setScopedSubscriptions('detail-modal', []);
      return;
    }
    let active = true;
    const isCancelled = () => !active;

    refreshIncidentState(isCancelled);

    RealtimeService.setScopedSubscriptions('detail-modal', [targetIncidentId]);
    const removeListener = RealtimeService.addListener({
      onIncidentUpdated: (evt) => {
        if (evt.incidentId === targetIncidentId) {
          refreshIncidentState(isCancelled);
        }
      },
    });

    const interval =
      targetIncidentStatus === 'SEARCHING'
        ? setInterval(() => {
            refreshIncidentState(isCancelled);
          }, 20_000)
        : null;

    return () => {
      active = false;
      removeListener();
      RealtimeService.setScopedSubscriptions('detail-modal', []);
      if (interval) clearInterval(interval);
    };
  }, [visible, targetIncidentId, targetIncidentStatus, refreshIncidentState]);

  if (!currentIncident) return null;

  const activeTracking = tracking?.incidentId === currentIncident.id ? tracking : null;
  const responders = incidentResponders[currentIncident.id] || [];
  const isCreator = currentIncident.userId === currentUserId;
  const myParticipation = responders.find((r) => r.responderId === currentUserId);
  const isParticipating = !!myParticipation;
  const isActiveParticipant = !!myParticipation && myParticipation.status !== 'WITHDRAWN';

  const status = getIncidentStatusMeta(currentIncident.status);
  const isOpen =
    currentIncident.status !== 'RESOLVED' && currentIncident.status !== 'CANCELLED';
  const canAccept = isResponderRole && !isParticipating && !isCreator;
  const hasActions = isOpen && (canAccept || isActiveParticipant || isCreator);
  const isBusy = activeAction !== null;

  const matchingLiveNearby =
    liveNearby?.incidentId === currentIncident.id ? liveNearby : null;
  const effectiveDispatchStatus =
    activeTracking?.dispatchStatus ?? currentIncident.dispatchStatus;
  const isSearchingWithNoResponder =
    currentIncident.status === 'SEARCHING' && responders.length === 0;
  const nearbyCount =
    matchingLiveNearby && !matchingLiveNearby.failed ? matchingLiveNearby.count : null;
  const showAvailableNearbyBanner =
    isSearchingWithNoResponder && nearbyCount !== null && nearbyCount > 0;
  const showNoRespondersWarning =
    isSearchingWithNoResponder &&
    (nearbyCount === 0 ||
      (matchingLiveNearby?.failed &&
        !matchingLiveNearby.rateLimited &&
        effectiveDispatchStatus === 'NO_RESPONDERS_FOUND'));

  const handleCancel = () => {
    Alert.alert(
      "Annuler l'alerte ?",
      "Êtes-vous sûr de vouloir annuler ce signalement d'urgence ?",
      [
        { text: "Non", style: "cancel" },
        {
          text: "Oui, annuler",
          style: "destructive",
          onPress: async () => {
            setActiveAction('cancel');
            try {
              const ok = await cancelIncident(currentIncident.id);
              if (ok) {
                onClose();
              } else {
                Alert.alert("Erreur", "Impossible d'annuler cette alerte pour le moment.");
              }
            } finally {
              setActiveAction(null);
            }
          },
        },
      ]
    );
  };

  const handleResolve = () => {
    Alert.alert(
      "Clôturer l'incident ?",
      "Confirmez-vous que la situation d'urgence est terminée ?",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Confirmer la résolution",
          onPress: async () => {
            setActiveAction('resolve');
            try {
              const ok = await resolveIncident(currentIncident.id);
              if (ok) {
                onClose();
              } else {
                Alert.alert("Erreur", "Impossible de clôturer cet incident pour le moment.");
              }
            } finally {
              setActiveAction(null);
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        {/* Toucher l'arrière-plan ferme la feuille */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Fermer"
        />

        <View style={[styles.sheet, { maxHeight: windowHeight * 0.9 }]}>
          {/* En-tête */}
          <View style={styles.header}>
            <View style={styles.headerText}>
              <View style={styles.statusWrap}>
                <View style={[styles.statusDot, { backgroundColor: status.color }]} />
                <Text style={[styles.statusText, { color: status.color }]}>
                  {status.label}
                </Text>
              </View>
              <Text style={styles.title}>Alerte #{currentIncident.id.slice(0, 8)}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Fermer"
            >
              <Ionicons name="close" size={22} color={COLORS.ink} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Description */}
            <View style={styles.block}>
              <Text style={styles.label}>Description</Text>
              <Text style={styles.description}>
                {currentIncident.description || "Aucune description détaillée fournie."}
              </Text>
            </View>

            {/* Lieu et dates */}
            <InfoRow
              label="Coordonnées GPS"
              value={`${currentIncident.latitude.toFixed(5)}, ${currentIncident.longitude.toFixed(5)}`}
            />
            {isResponderOrAdmin && currentIncident.zoneRiskLevel ? (
              <View style={styles.zoneInfoBox}>
                <View style={styles.zoneInfoHeader}>
                  <Text style={styles.zoneInfoLabel}>Zone d&apos;intervention</Text>
                  <View
                    style={[
                      styles.zoneRiskPill,
                      {
                        backgroundColor:
                          RISK_LEVEL_META[currentIncident.zoneRiskLevel]?.softBg ??
                          COLORS.field,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.statusDot,
                        {
                          backgroundColor:
                            RISK_LEVEL_META[currentIncident.zoneRiskLevel]?.color ??
                            COLORS.muted,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.zoneRiskText,
                        {
                          color:
                            RISK_LEVEL_META[currentIncident.zoneRiskLevel]?.color ??
                            COLORS.ink,
                        },
                      ]}
                    >
                      Risque géographique :{' '}
                      {RISK_LEVEL_META[currentIncident.zoneRiskLevel]?.label ??
                        currentIncident.zoneRiskLevel}
                    </Text>
                  </View>
                </View>
                <Text style={styles.zoneInfoName}>
                  {currentIncident.rescueZoneName || 'Zone de secours'}
                  {(currentIncident.matchedZonesCount ?? 0) > 1
                    ? ` (+${(currentIncident.matchedZonesCount ?? 1) - 1} autre${
                        (currentIncident.matchedZonesCount ?? 1) > 2 ? 's' : ''
                      } zone${(currentIncident.matchedZonesCount ?? 1) > 2 ? 's' : ''})`
                    : ''}
                </Text>
              </View>
            ) : null}
            <InfoRow
              label="Date du signalement"
              value={new Date(currentIncident.createdAt).toLocaleString('fr-FR')}
            />
            {currentIncident.resolvedAt && (
              <InfoRow
                label="Date de résolution"
                value={new Date(currentIncident.resolvedAt).toLocaleString('fr-FR')}
              />
            )}

            {/* Secouristes */}
            {showAvailableNearbyBanner && (
              <View style={styles.dispatchAvailable}>
                <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.ok} />
                <Text style={styles.dispatchAvailableText}>
                  {nearbyCount}{' '}
                  {nearbyCount === 1
                    ? 'secouriste disponible localisé dans un rayon de 10 km. En attente de prise en charge.'
                    : 'secouristes disponibles localisés dans un rayon de 10 km. En attente de prise en charge.'}
                </Text>
              </View>
            )}

            {showNoRespondersWarning && (
              <View style={styles.dispatchWarning}>
                <Ionicons name="alert-circle-outline" size={18} color={COLORS.warn} />
                <Text style={styles.dispatchWarningText}>
                  Aucun secouriste disponible n&apos;a été localisé dans un rayon de 10 km pour le
                  moment.
                </Text>
              </View>
            )}

            {isActiveParticipant &&
              myParticipation &&
              (myParticipation.status === 'ACCEPTED' ||
                myParticipation.status === 'EN_ROUTE') &&
              isOpen && (
                <View style={styles.routeSummaryCard}>
                  <View style={styles.routeSummaryHeader}>
                    <View style={styles.routeSummaryTitleWrap}>
                      <Ionicons name="navigate-outline" size={18} color={COLORS.info} />
                      <Text style={styles.routeSummaryTitle}>Itinéraire routier Mapbox</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        void PlannedRouteController.calculateForMission(
                          dispatch,
                          {
                            incidentId: currentIncident.id,
                            latitude: currentIncident.latitude,
                            longitude: currentIncident.longitude,
                          },
                          { forceFreshPosition: true, force: true }
                        );
                      }}
                      disabled={isCalculatingRoute}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={styles.routeSummaryAction}>Recalculer</Text>
                    </TouchableOpacity>
                  </View>

                  {isCalculatingRoute && activeRouteIncidentId === currentIncident.id ? (
                    <View style={styles.routeSummaryLoading}>
                      <ActivityIndicator size="small" color={COLORS.info} />
                      <Text style={styles.routeSummaryMuted}>
                        Calcul de l&apos;itinéraire en cours…
                      </Text>
                    </View>
                  ) : routeError && activeRouteIncidentId === currentIncident.id ? (
                    <Text style={styles.routeSummaryError}>{routeError}</Text>
                  ) : plannedRoute?.incidentId === currentIncident.id ? (
                    <View style={styles.routeSummaryStats}>
                      <Text style={styles.routeSummaryMetrics}>
                        {formatRouteDistance(plannedRoute.distanceMeters)} ·{' '}
                        {formatRouteDuration(plannedRoute.durationSeconds)} estimé(s)
                      </Text>
                      <TouchableOpacity
                        style={styles.routeMapLink}
                        onPress={() => {
                          onClose();
                          navigation.navigate(APP_ROUTES.main.map);
                        }}
                      >
                        <Text style={styles.routeMapLinkText}>Ouvrir la carte</Text>
                        <Ionicons name="arrow-forward" size={14} color={COLORS.info} />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <Text style={styles.routeSummaryMuted}>
                      Ouvrez la carte pour afficher l&apos;itinéraire en direct.
                    </Text>
                  )}
                </View>
              )}

            <Text style={[styles.label, styles.respondersLabel]}>
              Secouristes mobilisés ({responders.length})
            </Text>
            {responders.length === 0 ? (
              <Text style={styles.emptyResponders}>
                Aucun secouriste n&apos;a encore accepté cette alerte.
              </Text>
            ) : (
              responders.map((r, index) => {
                const rStatus = getResponderStatusMeta(r.status);
                const rTrack = activeTracking?.responders?.find((t) => t.responderId === r.responderId);
                const directText =
                  typeof rTrack?.distanceDirectMeters === 'number'
                    ? `Distance directe : ${
                        rTrack.distanceDirectMeters < 1000
                          ? `${Math.round(rTrack.distanceDirectMeters)} m`
                          : `${(rTrack.distanceDirectMeters / 1000).toFixed(1)} km`
                      }`
                    : 'Position indisponible';
                const routeText =
                  typeof rTrack?.routeLengthMeters === 'number' && rTrack.routeLengthMeters > 0
                    ? ` · Parcours effectué : ${
                        rTrack.routeLengthMeters < 1000
                          ? `${Math.round(rTrack.routeLengthMeters)} m`
                          : `${(rTrack.routeLengthMeters / 1000).toFixed(1)} km`
                      }`
                    : '';

                return (
                  <View
                    key={r.responderId}
                    style={[
                      styles.responderRow,
                      index < responders.length - 1 && styles.responderDivider,
                    ]}
                  >
                    <View style={styles.responderAvatar}>
                      <Ionicons name="shield-outline" size={18} color={COLORS.ink} />
                    </View>
                    <View style={styles.responderText}>
                      <Text style={styles.responderTitle}>
                        {r.responderId === currentUserId
                          ? 'Vous (Secouriste)'
                          : `Secouriste #${r.responderId.slice(0, 6)}`}
                      </Text>
                      <Text style={styles.responderSub}>
                        Accepté à{' '}
                        {new Date(r.acceptedAt).toLocaleTimeString('fr-FR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                      <Text style={styles.responderSub}>
                        {directText}
                        {routeText}
                      </Text>
                    </View>
                    <Text style={[styles.responderStatus, { color: rStatus.color }]}>
                      {rStatus.label}
                    </Text>
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Actions */}
          {hasActions && (
            <View style={[styles.actions, { paddingBottom: insets.bottom + 16 }]}>
              {/* Secouriste : pas encore accepté */}
              {canAccept && (
                <>
                  <ActionButton
                    label="Accepter l'intervention"
                    loading={activeAction === 'accept'}
                    disabled={isBusy}
                    onPress={async () => {
                      setActiveAction('accept');
                      try {
                        const ok = await acceptIncident(currentIncident.id);
                        if (ok) {
                          Alert.alert(
                            'Intervention acceptée',
                            "L'itinéraire routier vers l'incident est en cours de préparation.",
                            [
                              { text: 'Rester ici', style: 'cancel' },
                              {
                                text: "Voir l'itinéraire",
                                onPress: () => {
                                  onClose();
                                  navigation.navigate(APP_ROUTES.main.map);
                                },
                              },
                            ]
                          );
                        }
                      } finally {
                        setActiveAction(null);
                      }
                    }}
                  />
                  <ActionButton
                    variant="text"
                    label="Décliner"
                    loading={activeAction === 'decline'}
                    disabled={isBusy}
                    onPress={async () => {
                      setActiveAction('decline');
                      try {
                        await declineIncident(currentIncident.id);
                        onClose();
                      } finally {
                        setActiveAction(null);
                      }
                    }}
                  />
                </>
              )}

              {/* Secouriste : intervention en cours */}
              {isActiveParticipant && myParticipation && (
                <>
                  <Text style={styles.actionsLabel}>Votre intervention</Text>

                  {myParticipation.status === 'ACCEPTED' && (
                    <ActionButton
                      label="Je suis en route"
                      loading={activeAction === 'status'}
                      disabled={isBusy}
                      onPress={async () => {
                        setActiveAction('status');
                        try {
                          await updateStatus(currentIncident.id, 'EN_ROUTE');
                        } finally {
                          setActiveAction(null);
                        }
                      }}
                    />
                  )}

                  {myParticipation.status === 'EN_ROUTE' && (
                    <ActionButton
                      label="Je suis arrivé sur place"
                      loading={activeAction === 'status'}
                      disabled={isBusy}
                      onPress={async () => {
                        setActiveAction('status');
                        try {
                          await updateStatus(currentIncident.id, 'ARRIVED');
                        } finally {
                          setActiveAction(null);
                        }
                      }}
                    />
                  )}

                  {myParticipation.status === 'ARRIVED' && (
                    <ActionButton
                      label="Clôturer / Résolu"
                      loading={activeAction === 'resolve'}
                      disabled={isBusy}
                      onPress={handleResolve}
                    />
                  )}

                  {myParticipation.status !== 'WITHDRAWN' && (
                    <ActionButton
                      variant="danger"
                      label="Se désister de l'intervention"
                      loading={activeAction === 'status'}
                      disabled={isBusy}
                      onPress={() => {
                        Alert.alert(
                          "Confirmer le désistement ?",
                          "Vous ne participerez plus à cette intervention.",
                          [
                            { text: "Annuler", style: "cancel" },
                            {
                              text: "Se désister",
                              style: "destructive",
                              onPress: async () => {
                                setActiveAction('status');
                                try {
                                  const ok = await updateStatus(currentIncident.id, 'WITHDRAWN');
                                  if (ok) {
                                    onClose();
                                  }
                                } finally {
                                  setActiveAction(null);
                                }
                              },
                            },
                          ]
                        );
                      }}
                    />
                  )}
                </>
              )}

              {/* Créateur de l'alerte */}
              {isCreator && (
                <>
                  <ActionButton
                    label="Marquer comme résolu"
                    loading={activeAction === 'resolve'}
                    disabled={isBusy}
                    onPress={handleResolve}
                  />
                  <ActionButton
                    variant="danger"
                    label="Annuler cette alerte"
                    loading={activeAction === 'cancel'}
                    disabled={isBusy}
                    onPress={handleCancel}
                  />
                </>
              )}
            </View>
          )}

          {/* Marge de sécurité quand il n'y a aucune action */}
          {!hasActions && <View style={{ height: insets.bottom + 8 }} />}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(22, 24, 29, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },

  // En-tête
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 8,
  },
  headerText: {
    flex: 1,
  },
  statusWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '700',
  },
  title: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.6,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.field,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Contenu
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingBottom: 16,
  },
  block: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  label: {
    fontSize: 13,
    color: COLORS.muted,
    marginBottom: 4,
  },
  description: {
    fontSize: 17,
    lineHeight: 24,
    color: COLORS.ink,
  },
  infoRow: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  infoLabel: {
    fontSize: 13,
    color: COLORS.muted,
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
  },
  zoneInfoBox: {
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginTop: 12,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 6,
  },
  zoneInfoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  zoneInfoLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  zoneRiskPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  zoneRiskText: {
    fontSize: 12,
    fontWeight: '700',
  },
  zoneInfoName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },

  // Secouristes
  dispatchAvailable: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  dispatchAvailableText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: '#065F46',
    fontWeight: '500',
  },
  dispatchWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  dispatchWarningText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: '#9A3412',
    fontWeight: '500',
  },
  respondersLabel: {
    marginTop: 20,
    marginBottom: 4,
    fontWeight: '600',
    color: COLORS.ink,
    fontSize: 14,
  },
  emptyResponders: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
  },
  responderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  responderDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  responderAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  responderText: {
    flex: 1,
  },
  responderTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
  },
  responderSub: {
    marginTop: 1,
    fontSize: 13,
    color: COLORS.muted,
  },
  responderStatus: {
    fontSize: 13,
    fontWeight: '700',
  },

  // Actions
  actions: {
    paddingHorizontal: 24,
    paddingTop: 12,
    gap: 4,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    backgroundColor: '#FFFFFF',
  },
  actionsLabel: {
    fontSize: 13,
    color: COLORS.muted,
    marginBottom: 4,
  },
  primaryBtn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  textBtn: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.muted,
  },
  dangerBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.signal,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  routeSummaryCard: {
    marginTop: 16,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 8,
  },
  routeSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  routeSummaryTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  routeSummaryTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  routeSummaryAction: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.info,
  },
  routeSummaryLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  routeSummaryMuted: {
    fontSize: 13,
    color: COLORS.muted,
  },
  routeSummaryError: {
    fontSize: 13,
    color: COLORS.signal,
    fontWeight: '500',
  },
  routeSummaryStats: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  routeSummaryMetrics: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  routeMapLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  routeMapLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.info,
  },
});