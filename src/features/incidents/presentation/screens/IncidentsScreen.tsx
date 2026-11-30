import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import useIncidents from '@/src/features/incidents/hooks/useIncidents';
import {
  IncidentResponse,
  IncidentStatus,
} from '@/src/features/incidents/models/IncidentModels';
import CreateIncidentModal from '@/src/features/incidents/presentation/components/CreateIncidentModal';
import IncidentDetailModal from '@/src/features/incidents/presentation/components/IncidentDetailModal';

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

const getStatusMeta = (status: IncidentStatus) => {
  switch (status) {
    case 'SEARCHING':
      return { label: 'En recherche', color: COLORS.warn };
    case 'IN_PROGRESS':
      return { label: 'Secours en route', color: COLORS.info };
    case 'RESOLVED':
      return { label: 'Résolu', color: COLORS.ok };
    case 'CANCELLED':
      return { label: 'Annulé', color: COLORS.muted };
    default:
      return { label: String(status), color: COLORS.muted };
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
  onPress: () => void;
};

function IncidentRow({ item, onPress }: IncidentRowProps) {
  const status = getStatusMeta(item.status);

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

      <Text style={styles.rowMeta}>
        #{item.id.slice(0, 8)} · {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
      </Text>
    </TouchableOpacity>
  );
}

export default function IncidentsScreen() {
  const {
    myIncidents,
    nearbyIncidents,
    isLoading,
    isCreating,
    isResponder,
    fetchMyIncidents,
    fetchNearbyIncidents,
    createIncident,
  } = useIncidents();

  // Responder view: 'MY' vs 'NEARBY'
  const [activeTab, setActiveTab] = useState<'MY' | 'NEARBY'>('MY');
  // Status filter: 'ALL' | 'ACTIVE' | 'RESOLVED'
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'RESOLVED'>('ALL');

  const [selectedIncident, setSelectedIncident] = useState<IncidentResponse | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Load initial data
  useEffect(() => {
    fetchMyIncidents();
    if (isResponder) {
      fetchNearbyIncidents();
    }
  }, [isResponder]);

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    if (isResponder && activeTab === 'NEARBY') {
      await fetchNearbyIncidents();
    } else {
      await fetchMyIncidents();
    }
    setIsRefreshing(false);
  }, [activeTab, isResponder, fetchMyIncidents, fetchNearbyIncidents]);

  const rawList = isResponder && activeTab === 'NEARBY' ? nearbyIncidents : myIncidents;

  const filteredIncidents = rawList.filter((item) => {
    if (filter === 'ACTIVE') {
      return item.status === 'SEARCHING' || item.status === 'IN_PROGRESS';
    }
    if (filter === 'RESOLVED') {
      return item.status === 'RESOLVED' || item.status === 'CANCELLED';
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
        {/* Onglets secouriste (Mes alertes / À proximité) */}
        {isResponder && (
          <View style={styles.tabs}>
            {(
              [
                { key: 'MY', label: `Mes alertes (${myIncidents.length})` },
                { key: 'NEARBY', label: `À proximité (${nearbyIncidents.length})` },
              ] as const
            ).map((tab) => {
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
        {isLoading && !isRefreshing && rawList.length === 0 ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.signal} />
            <Text style={styles.loadingText}>Chargement des incidents…</Text>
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
                onPress={() => {
                  setSelectedIncident(item);
                  setIsDetailOpen(true);
                }}
              />
            )}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyTitle}>
                  {activeTab === 'NEARBY'
                    ? 'Aucun incident signalé à proximité'
                    : 'Aucune alerte pour le moment'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {activeTab === 'NEARBY'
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
  rowMeta: {
    marginTop: 6,
    fontSize: 13,
    color: COLORS.muted,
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