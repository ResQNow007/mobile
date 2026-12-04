import React, { useEffect, useState } from 'react';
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
import {
  extractExteriorVertices,
  RescueZoneResponse,
  RISK_LEVEL_META,
} from '../../models/RescueZoneModels';
import { IncidentResponse } from '@/src/features/incidents/models/IncidentModels';
import IncidentApis from '@/src/features/incidents/apis/IncidentApis';

interface RescueZoneDetailModalProps {
  visible: boolean;
  zone: RescueZoneResponse | null;
  isAdmin: boolean;
  onClose: () => void;
  onSelectIncident: (incident: IncidentResponse) => void;
  onEditZone?: (zone: RescueZoneResponse) => void;
  onToggleActiveZone?: (zone: RescueZoneResponse) => Promise<void>;
}

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  line: '#E6E8EC',
  field: '#F3F4F6',
  ok: '#1F9D6B',
  warn: '#C77700',
  info: '#2563EB',
};

export default function RescueZoneDetailModal({
  visible,
  zone,
  isAdmin,
  onClose,
  onSelectIncident,
  onEditZone,
  onToggleActiveZone,
}: RescueZoneDetailModalProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const [zoneIncidents, setZoneIncidents] = useState<IncidentResponse[]>([]);
  const [isLoadingIncidents, setIsLoadingIncidents] = useState(false);
  const [incidentsError, setIncidentsError] = useState<string | null>(null);
  const [isToggling, setIsToggling] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!visible || !zone?.id) {
      Promise.resolve().then(() => {
        if (cancelled) return;
        setZoneIncidents([]);
        setIncidentsError(null);
      });
      return () => {
        cancelled = true;
      };
    }

    Promise.resolve().then(() => {
      if (cancelled) return;
      setIsLoadingIncidents(true);
      setIncidentsError(null);

      IncidentApis.getIncidentsInZone({ zoneId: zone.id })
        .then((list) => {
          if (!cancelled) {
            setZoneIncidents(list);
          }
        })
        .catch((err: any) => {
          if (!cancelled) {
            setIncidentsError(
              err?.message || 'Impossible de charger les incidents de cette zone.'
            );
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoadingIncidents(false);
          }
        });
    });

    return () => {
      cancelled = true;
    };
  }, [visible, zone?.id]);

  if (!zone) return null;

  const riskMeta = RISK_LEVEL_META[zone.riskLevel] ?? RISK_LEVEL_META.MEDIUM;
  const verticesCount = extractExteriorVertices(zone.geometry).length;

  const handleConfirmToggle = () => {
    if (!onToggleActiveZone) return;
    Alert.alert(
      zone.active ? 'Désactiver la zone ?' : 'Réactiver la zone ?',
      zone.active
        ? `La zone « ${zone.name} » ne sera plus active sur la carte des secouristes.`
        : `La zone « ${zone.name} » redeviendra active.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: zone.active ? 'Désactiver' : 'Réactiver',
          style: zone.active ? 'destructive' : 'default',
          onPress: async () => {
            setIsToggling(true);
            try {
              await onToggleActiveZone(zone);
            } finally {
              setIsToggling(false);
            }
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Fermer"
        />

        <View style={[styles.sheet, { maxHeight: windowHeight * 0.88 }]}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <View style={styles.badgesRow}>
                <View style={[styles.riskBadge, { backgroundColor: riskMeta.softBg }]}>
                  <View
                    style={[styles.riskDot, { backgroundColor: riskMeta.color }]}
                  />
                  <Text style={[styles.riskLabel, { color: riskMeta.color }]}>
                    Risque {riskMeta.label.toLowerCase()}
                  </Text>
                </View>
                {isAdmin ? (
                  <View
                    style={[
                      styles.statusPill,
                      zone.active ? styles.statusActive : styles.statusInactive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: zone.active ? COLORS.ok : COLORS.muted },
                      ]}
                    >
                      {zone.active ? 'Active' : 'Désactivée'}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.title}>{zone.name}</Text>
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
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: isAdmin ? 16 : insets.bottom + 20 },
            ]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.block}>
              <Text style={styles.label}>Description</Text>
              <Text style={styles.description}>
                {zone.description || 'Aucune description renseignée pour cette zone.'}
              </Text>
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Géométrie</Text>
              <Text style={styles.infoValue}>
                Polygone ({verticesCount} sommets · WGS84)
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Créée le</Text>
              <Text style={styles.infoValue}>
                {new Date(zone.createdAt).toLocaleString('fr-FR')}
              </Text>
            </View>

            {/* Incidents actifs situés dans la zone */}
            <Text style={[styles.label, styles.sectionMargin]}>
              Incidents actifs dans cette zone ({zoneIncidents.length})
            </Text>

            {isLoadingIncidents ? (
              <View style={styles.stateBox}>
                <ActivityIndicator size="small" color={COLORS.signal} />
                <Text style={styles.stateText}>Recherche spatiale en cours…</Text>
              </View>
            ) : incidentsError ? (
              <Text style={styles.errorText}>{incidentsError}</Text>
            ) : zoneIncidents.length === 0 ? (
              <Text style={styles.emptyText}>
                Aucun incident actif signalé dans cette zone.
              </Text>
            ) : (
              zoneIncidents.map((inc) => {
                const isSearching = inc.status === 'SEARCHING';
                const statusColor = isSearching ? COLORS.warn : COLORS.info;
                const statusLabel = isSearching
                  ? 'En attente de secours'
                  : 'Intervention en cours';
                return (
                  <TouchableOpacity
                    key={inc.id}
                    style={styles.incidentRow}
                    onPress={() => onSelectIncident(inc)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                  >
                    <View style={styles.incidentInfo}>
                      <View style={styles.incidentStatusRow}>
                        <View
                          style={[
                            styles.riskDot,
                            { backgroundColor: statusColor },
                          ]}
                        />
                        <Text
                          style={[styles.incidentStatus, { color: statusColor }]}
                        >
                          {statusLabel}
                        </Text>
                      </View>
                      <Text style={styles.incidentDesc} numberOfLines={2}>
                        {inc.description || `Alerte #${inc.id.slice(0, 8)}`}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={COLORS.muted}
                    />
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          {isAdmin && (onEditZone || onToggleActiveZone) ? (
            <View style={[styles.actions, { paddingBottom: insets.bottom + 16 }]}>
              {onEditZone ? (
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => onEditZone(zone)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryBtnText}>Modifier la zone</Text>
                </TouchableOpacity>
              ) : null}

              {onToggleActiveZone ? (
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={handleConfirmToggle}
                  disabled={isToggling}
                  activeOpacity={0.75}
                >
                  {isToggling ? (
                    <ActivityIndicator size="small" color={COLORS.signal} />
                  ) : (
                    <Text
                      style={[
                        styles.secondaryBtnText,
                        { color: zone.active ? COLORS.signal : COLORS.ok },
                      ]}
                    >
                      {zone.active ? 'Désactiver la zone' : 'Réactiver la zone'}
                    </Text>
                  )}
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(22, 24, 29, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  headerText: {
    flex: 1,
    paddingRight: 12,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  riskBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  riskDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  riskLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusActive: {
    backgroundColor: '#ECFDF5',
  },
  statusInactive: {
    backgroundColor: COLORS.field,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.4,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 18,
  },
  block: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    color: COLORS.muted,
    marginBottom: 6,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.ink,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  infoLabel: {
    fontSize: 14,
    color: COLORS.muted,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  sectionMargin: {
    marginTop: 18,
  },
  stateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  stateText: {
    fontSize: 14,
    color: COLORS.muted,
  },
  errorText: {
    fontSize: 14,
    color: COLORS.signal,
    paddingVertical: 8,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.muted,
    paddingVertical: 8,
  },
  incidentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  incidentInfo: {
    flex: 1,
  },
  incidentStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  incidentStatus: {
    fontSize: 12,
    fontWeight: '700',
  },
  incidentDesc: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  actions: {
    paddingHorizontal: 24,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    gap: 10,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryBtn: {
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
