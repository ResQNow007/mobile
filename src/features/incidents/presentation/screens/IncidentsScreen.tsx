import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import ToastService from '@/src/core/components/ToastService';
import IncidentApis from '@/src/features/incidents/apis/IncidentApis';
import RealtimeService from '@/src/features/incidents/services/RealtimeService';
import { setPendingDeepLinkIncidentId } from '@/src/features/incidents/presentation/redux/incidentSlice';
import useIncidents from '@/src/features/incidents/hooks/useIncidents';
import { IncidentResponse } from '@/src/features/incidents/models/IncidentModels';
import CreateIncidentModal from '@/src/features/incidents/presentation/components/CreateIncidentModal';
import IncidentDetailModal from '@/src/features/incidents/presentation/components/IncidentDetailModal';
import RescueZoneApis from '@/src/features/rescueZones/apis/RescueZoneApis';
import {
  RISK_LEVEL_LIST,
  RISK_LEVEL_META,
  RescueZoneResponse,
  RiskLevel,
} from '@/src/features/rescueZones/models/RescueZoneModels';

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  faint: '#9AA1AE',
  line: '#E6E8EC',
  chip: '#F3F4F6',
  warn: '#C77700',
  info: '#2563EB',
  ok: '#1F9D6B',
};

const isIncidentFinishedForView = (
  item: IncidentResponse,
  isResponderView: boolean
): boolean => {
  if (item.status === 'RESOLVED' || item.status === 'CANCELLED') {
    return true;
  }
  return isResponderView && item.myResponderStatus === 'WITHDRAWN';
};

const getStatusMeta = (item: IncidentResponse, isResponderView: boolean) => {
  if (isResponderView && item.myResponderStatus === 'WITHDRAWN') {
    return { label: 'Désisté', color: COLORS.muted };
  }
  switch (item.status) {
    case 'SEARCHING':
      return { label: 'En recherche', color: COLORS.warn };
    case 'IN_PROGRESS':
      return { label: 'Secours en route', color: COLORS.info };
    case 'RESOLVED':
      return { label: 'Résolu', color: COLORS.ok };
    case 'CANCELLED':
      return { label: 'Annulé', color: COLORS.muted };
    default:
      return { label: String(item.status), color: COLORS.muted };
  }
};

const formatTime = (dateStr: string) => {
  try {
    const date = new Date(dateStr);
    const diffMin = Math.round((Date.now() - date.getTime()) / 60000);
    if (diffMin < 1) return "À l'instant";
    if (diffMin < 60) return `Il y a ${diffMin} min`;
    const diffHours = Math.round(diffMin / 60);
    if (diffHours < 24) return `Il y a ${diffHours}h`;
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  } catch {
    return dateStr;
  }
};

type IncidentRowProps = {
  item: IncidentResponse;
  isResponderView: boolean;
  showZoneInfo: boolean;
  onPress: () => void;
};

function IncidentRow({
  item,
  isResponderView,
  showZoneInfo,
  onPress,
}: IncidentRowProps) {
  const status = getStatusMeta(item, isResponderView);
  const zoneMeta = item.zoneRiskLevel ? RISK_LEVEL_META[item.zoneRiskLevel] : null;

  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.6}
      accessibilityRole="button"
    >
      <View style={styles.rowTop}>
        <View style={styles.statusWrap}>
          <View style={[styles.statusDot, { backgroundColor: status.color }]} />
          <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
        </View>
        <Text style={styles.timeText}>{formatTime(item.createdAt)}</Text>
      </View>

      <Text style={styles.rowTitle} numberOfLines={2}>
        {item.description || "Alerte d'urgence sans description"}
      </Text>

      <View style={styles.rowMetaWrap}>
        <Text style={styles.rowMeta}>
          #{item.id.slice(0, 8)} · {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
        </Text>
        {showZoneInfo && zoneMeta ? (
          <View style={[styles.zoneBadge, { backgroundColor: zoneMeta.softBg }]}>
            <View style={[styles.zoneBadgeDot, { backgroundColor: zoneMeta.color }]} />
            <Text style={[styles.zoneBadgeText, { color: zoneMeta.color }]} numberOfLines={1}>
              {item.rescueZoneName || 'Zone'} · {zoneMeta.label}
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

export default function IncidentsScreen() {
  const dispatch = useAppDispatch();
  const pendingDeepLinkIncidentId = useAppSelector(
    (state) => state.incidents.pendingDeepLinkIncidentId
  );
  const userRoles = useAppSelector((state) => state.auth.user?.roles) || [];
  const {
    myIncidents,
    myInterventions,
    nearbyIncidents,
    isLoading,
    isCreating,
    isResponder,
    fetchMyIncidents,
    fetchMyInterventions,
    fetchNearbyIncidents,
    createIncident,
  } = useIncidents();

  const isAdmin = userRoles.includes('ADMIN');
  const canUseZones = isResponder || isAdmin;

  // Responder / Admin tabs: 'MY' | 'NEARBY' | 'ZONE'
  const [activeTab, setActiveTab] = useState<'MY' | 'NEARBY' | 'ZONE'>('MY');
  // Status filter: 'ALL' | 'ACTIVE' | 'RESOLVED'
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'RESOLVED'>('ALL');

  // Zone filtering state (RESPONDER / ADMIN only)
  const [activeZones, setActiveZones] = useState<RescueZoneResponse[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedRiskFilter, setSelectedRiskFilter] = useState<RiskLevel | null>(null);
  const [zoneIncidents, setZoneIncidents] = useState<IncidentResponse[]>([]);
  const [isLoadingZones, setIsLoadingZones] = useState(false);
  const [isLoadingZoneIncidents, setIsLoadingZoneIncidents] = useState(false);
  const [zoneError, setZoneError] = useState<string | null>(null);

  const [selectedIncident, setSelectedIncident] = useState<IncidentResponse | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isFocused = useIsFocused();
  const prevFocusedRef = useRef(isFocused);
  const lastWsRefreshAtRef = useRef(0);

  const fetchResponderLists = useCallback(async () => {
    await Promise.all([fetchNearbyIncidents(), fetchMyInterventions()]);
  }, [fetchNearbyIncidents, fetchMyInterventions]);

  const fetchAvailableZones = useCallback(async () => {
    if (!canUseZones) return;
    setIsLoadingZones(true);
    try {
      const list = await RescueZoneApis.getZones({ active: true });
      setActiveZones(list);
    } catch {
      // Non-fatal: incidents can still be queried by risk level
    } finally {
      setIsLoadingZones(false);
    }
  }, [canUseZones]);

  const fetchZoneIncidents = useCallback(async () => {
    if (!canUseZones) return;
    setIsLoadingZoneIncidents(true);
    setZoneError(null);
    try {
      const data = await IncidentApis.getIncidentsInZone({
        zoneId: selectedZoneId ?? undefined,
        riskLevel: selectedRiskFilter ?? undefined,
        includeResolved: true,
      });
      setZoneIncidents(data);
    } catch (err: any) {
      setZoneError(
        err?.message || 'Impossible de charger les incidents par zone.'
      );
      setZoneIncidents([]);
    } finally {
      setIsLoadingZoneIncidents(false);
    }
  }, [canUseZones, selectedZoneId, selectedRiskFilter]);

  // Open exact incident detail when launched/tapped from push notification
  useEffect(() => {
    if (!pendingDeepLinkIncidentId) return;
    let active = true;
    const targetId = pendingDeepLinkIncidentId;
    dispatch(setPendingDeepLinkIncidentId(null));

    IncidentApis.getIncidentById(targetId)
      .then((incident) => {
        if (!active) return;
        setSelectedIncident(incident);
        setIsDetailOpen(true);
      })
      .catch((err: any) => {
        if (!active) return;
        ToastService.error(
          err?.message || "Impossible d'ouvrir les détails de cet incident."
        );
      });

    return () => {
      active = false;
    };
  }, [pendingDeepLinkIncidentId, dispatch]);

  // Load initial data
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      fetchMyIncidents();
      if (isResponder) {
        fetchResponderLists();
      }
      if (canUseZones) {
        fetchAvailableZones();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isResponder, canUseZones, fetchMyIncidents, fetchResponderLists, fetchAvailableZones]);

  // Fetch zone-filtered incidents when ZONE tab or filters change
  useEffect(() => {
    if (!canUseZones || activeTab !== 'ZONE') return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        fetchZoneIncidents();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [canUseZones, activeTab, fetchZoneIncidents]);

  // Refresh data when returning to the Incidents tab
  useEffect(() => {
    const becameFocused = isFocused && !prevFocusedRef.current;
    prevFocusedRef.current = isFocused;
    if (!becameFocused) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      fetchMyIncidents();
      if (isResponder) {
        fetchResponderLists();
      }
      if (canUseZones) {
        fetchAvailableZones();
        if (activeTab === 'ZONE') {
          fetchZoneIncidents();
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    isFocused,
    isResponder,
    canUseZones,
    activeTab,
    fetchMyIncidents,
    fetchResponderLists,
    fetchAvailableZones,
    fetchZoneIncidents,
  ]);

  // Keep active incidents synced in real time while screen is focused
  useEffect(() => {
    if (!isFocused) {
      RealtimeService.setScopedSubscriptions('incidents-screen', []);
      return;
    }

    const activeIds = Array.from(
      new Set([
        ...myIncidents
          .filter((i) => i.status === 'SEARCHING' || i.status === 'IN_PROGRESS')
          .map((i) => i.id),
        ...(isResponder
          ? [...nearbyIncidents, ...myInterventions]
            .filter((i) => i.status === 'SEARCHING' || i.status === 'IN_PROGRESS')
            .map((i) => i.id)
          : []),
        ...(canUseZones && activeTab === 'ZONE'
          ? zoneIncidents
            .filter((i) => i.status === 'SEARCHING' || i.status === 'IN_PROGRESS')
            .map((i) => i.id)
          : []),
      ])
    );
    RealtimeService.setScopedSubscriptions('incidents-screen', activeIds);
  }, [
    isFocused,
    isResponder,
    canUseZones,
    activeTab,
    myIncidents,
    nearbyIncidents,
    myInterventions,
    zoneIncidents,
  ]);

  useEffect(() => {
    if (!isFocused) return;
    const removeListener = RealtimeService.addListener({
      onIncidentUpdated: () => {
        const now = Date.now();
        if (now - lastWsRefreshAtRef.current < 2_500) return;
        lastWsRefreshAtRef.current = now;
        if (canUseZones && activeTab === 'ZONE') {
          fetchZoneIncidents();
        } else if (isResponder && activeTab === 'NEARBY') {
          fetchResponderLists();
        } else {
          fetchMyIncidents();
        }
      },
    });
    return () => {
      removeListener();
      RealtimeService.setScopedSubscriptions('incidents-screen', []);
    };
  }, [
    isFocused,
    isResponder,
    canUseZones,
    activeTab,
    fetchMyIncidents,
    fetchResponderLists,
    fetchZoneIncidents,
  ]);

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    if (canUseZones && activeTab === 'ZONE') {
      await Promise.all([fetchAvailableZones(), fetchZoneIncidents()]);
    } else if (isResponder && activeTab === 'NEARBY') {
      await fetchResponderLists();
    } else {
      await fetchMyIncidents();
    }
    setIsRefreshing(false);
  }, [
    activeTab,
    isResponder,
    canUseZones,
    fetchMyIncidents,
    fetchResponderLists,
    fetchAvailableZones,
    fetchZoneIncidents,
  ]);

  const responderIncidents = useMemo(() => {
    const byId = new Map<string, IncidentResponse>();
    for (const item of nearbyIncidents) {
      byId.set(item.id, item);
    }
    for (const item of myInterventions) {
      byId.set(item.id, item);
    }
    return Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
  }, [nearbyIncidents, myInterventions]);

  const isResponderTab = isResponder && activeTab === 'NEARBY';
  const isZoneTab = canUseZones && activeTab === 'ZONE';
  const rawList = isZoneTab
    ? zoneIncidents
    : isResponderTab
      ? responderIncidents
      : myIncidents;

  const filteredIncidents = rawList.filter((item) => {
    const finished = isIncidentFinishedForView(item, isResponderTab);
    if (filter === 'ACTIVE') {
      return !finished;
    }
    if (filter === 'RESOLVED') {
      return finished;
    }
    return true;
  });

  const filters: { key: 'ALL' | 'ACTIVE' | 'RESOLVED'; label: string }[] = [
    { key: 'ALL', label: `Tous (${rawList.length})` },
    { key: 'ACTIVE', label: 'En cours' },
    { key: 'RESOLVED', label: 'Terminés' },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      {/* En-tête rouge */}
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Incidents</Text>
          <Text style={styles.subtitle}>Suivi de vos alertes en temps réel</Text>
        </View>

        <TouchableOpacity
          style={styles.addButton}
          onPress={() => setIsCreateOpen(true)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Signaler un incident"
        >
          <Ionicons name="add" size={26} color={COLORS.signal} />
        </TouchableOpacity>
      </View>

      <View style={styles.sheet}>
        {/* Onglets secouriste / admin (Mes alertes / À proximité / Par zone) */}
        {canUseZones && (
          <View style={styles.tabs}>
            {[
              { key: 'MY' as const, label: `Mes alertes (${myIncidents.length})` },
              ...(isResponder
                ? [
                  {
                    key: 'NEARBY' as const,
                    label: `À proximité (${responderIncidents.length})`,
                  },
                ]
                : []),
              { key: 'ZONE' as const, label: 'Par zone' },
            ].map((tab) => {
              const active = activeTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.tab, active && styles.tabActive]}
                  onPress={() => setActiveTab(tab.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Filtres par niveau de risque et par zone (onglet Par zone) */}
        {isZoneTab && (
          <View style={styles.zoneFilterSection}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.zoneChipRow}
            >
              <TouchableOpacity
                style={[
                  styles.zoneChip,
                  selectedRiskFilter === null && styles.filterChipActive,
                ]}
                onPress={() => setSelectedRiskFilter(null)}
              >
                <Text
                  style={[
                    styles.zoneChipText,
                    selectedRiskFilter === null && styles.filterChipTextActive,
                  ]}
                >
                  Tous les risques
                </Text>
              </TouchableOpacity>
              {RISK_LEVEL_LIST.map((lvl) => {
                const meta = RISK_LEVEL_META[lvl];
                const active = selectedRiskFilter === lvl;
                return (
                  <TouchableOpacity
                    key={lvl}
                    style={[
                      styles.zoneChip,
                      active && { backgroundColor: meta.color },
                    ]}
                    onPress={() =>
                      setSelectedRiskFilter(active ? null : lvl)
                    }
                  >
                    <View
                      style={[
                        styles.zoneChipDot,
                        { backgroundColor: active ? '#FFFFFF' : meta.color },
                      ]}
                    />
                    <Text
                      style={[
                        styles.zoneChipText,
                        active && styles.filterChipTextActive,
                      ]}
                    >
                      {meta.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.zoneChipRow}
            >
              <TouchableOpacity
                style={[
                  styles.zoneChip,
                  selectedZoneId === null && styles.filterChipActive,
                ]}
                onPress={() => setSelectedZoneId(null)}
              >
                <Text
                  style={[
                    styles.zoneChipText,
                    selectedZoneId === null && styles.filterChipTextActive,
                  ]}
                >
                  Toutes les zones
                </Text>
              </TouchableOpacity>
              {isLoadingZones && activeZones.length === 0 ? (
                <View style={styles.zoneInlineLoading}>
                  <ActivityIndicator size="small" color={COLORS.muted} />
                </View>
              ) : (
                activeZones.map((zone) => {
                  const meta = RISK_LEVEL_META[zone.riskLevel];
                  const active = selectedZoneId === zone.id;
                  return (
                    <TouchableOpacity
                      key={zone.id}
                      style={[
                        styles.zoneChip,
                        active && styles.filterChipActive,
                      ]}
                      onPress={() =>
                        setSelectedZoneId(active ? null : zone.id)
                      }
                    >
                      <View
                        style={[
                          styles.zoneChipDot,
                          { backgroundColor: meta.color },
                        ]}
                      />
                      <Text
                        style={[
                          styles.zoneChipText,
                          active && styles.filterChipTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {zone.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        )}

        {/* Filtres */}
        <View style={styles.filterBar}>
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setFilter(f.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Liste */}
        {(isZoneTab ? isLoadingZoneIncidents : isLoading) &&
          !isRefreshing &&
          rawList.length === 0 ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.signal} />
            <Text style={styles.loadingText}>Chargement des incidents…</Text>
          </View>
        ) : isZoneTab && zoneError ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyTitle}>Erreur de chargement</Text>
            <Text style={styles.emptySubtitle}>{zoneError}</Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={fetchZoneIncidents}
            >
              <Text style={styles.retryButtonText}>Réessayer</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={filteredIncidents}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={onRefresh}
                colors={[COLORS.signal]}
                tintColor={COLORS.signal}
              />
            }
            renderItem={({ item }) => (
              <IncidentRow
                item={item}
                isResponderView={isResponderTab || (isZoneTab && isResponder)}
                showZoneInfo={canUseZones}
                onPress={() => {
                  setSelectedIncident(item);
                  setIsDetailOpen(true);
                }}
              />
            )}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyTitle}>
                  {activeTab === 'ZONE'
                    ? 'Aucun incident dans cette zone'
                    : activeTab === 'NEARBY'
                      ? 'Aucun incident signalé à proximité'
                      : 'Aucune alerte pour le moment'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {activeTab === 'ZONE'
                    ? 'Modifiez les filtres de zone ou de niveau de risque.'
                    : activeTab === 'NEARBY'
                      ? 'Toutes les alertes récentes ont été traitées.'
                      : 'Appuyez sur + pour signaler une urgence.'}
                </Text>
              </View>
            }
          />
        )}
      </View>

      {/* Detail Modal */}
      <IncidentDetailModal
        visible={isDetailOpen}
        incident={selectedIncident}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedIncident(null);
          onRefresh();
        }}
      />

      {/* Create Modal */}
      <CreateIncidentModal
        visible={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={async (description) => {
          const res = await createIncident(description);
          if (res) {
            Alert.alert(
              "Alerte transmise",
              `Votre incident #${res.id.slice(0, 8)} a été créé avec succès.`
            );
            onRefresh();
            return true;
          }
          ToastService.error("Impossible de créer l'alerte d'urgence.");
          return false;
        }}
        isSubmitting={isCreating}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.signal,
  },

  // En-tête
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 28,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.8,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 15,
    color: 'rgba(255,255,255,0.85)',
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Feuille blanche
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },

  // Onglets
  tabs: {
    flexDirection: 'row',
    gap: 24,
    marginHorizontal: 24,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  tab: {
    paddingTop: 18,
    paddingBottom: 12,
    marginBottom: -1,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: COLORS.ink,
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.muted,
  },
  tabTextActive: {
    color: COLORS.ink,
  },

  // Filtres
  filterBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.chip,
  },
  filterChipActive: {
    backgroundColor: COLORS.ink,
  },
  filterChipText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.muted,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },

  // Chargement
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: COLORS.muted,
  },

  // Liste
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    flexGrow: 1,
  },
  separator: {
    height: 1,
    backgroundColor: COLORS.line,
  },
  row: {
    paddingVertical: 18,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  statusWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
  timeText: {
    fontSize: 13,
    color: COLORS.muted,
  },
  rowTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: COLORS.ink,
  },
  rowMetaWrap: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  rowMeta: {
    fontSize: 13,
    color: COLORS.muted,
  },
  zoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    maxWidth: '65%',
  },
  zoneBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  zoneBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  zoneFilterSection: {
    paddingTop: 12,
    gap: 8,
  },
  zoneChipRow: {
    paddingHorizontal: 24,
    gap: 8,
    alignItems: 'center',
  },
  zoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.chip,
    maxWidth: 200,
  },
  zoneChipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  zoneChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
  },
  zoneInlineLoading: {
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  retryButton: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: COLORS.ink,
  },
  retryButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // État vide
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    paddingHorizontal: 24,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
    textAlign: 'center',
  },
});