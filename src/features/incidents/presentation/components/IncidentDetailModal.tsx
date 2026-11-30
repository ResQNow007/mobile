import React, { useEffect } from 'react';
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
  IncidentResponse,
  ResponderStatus,
} from '@/src/features/incidents/models/IncidentModels';
import useIncidents from '@/src/features/incidents/hooks/useIncidents';
import { useAppSelector } from '@/src/core/redux/hooks';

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
      {isPrimary && loading ? (
        <ActivityIndicator color="#FFFFFF" size="small" />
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

export default function IncidentDetailModal({
  visible,
  incident,
  onClose,
}: IncidentDetailModalProps) {
  const currentUserId = useAppSelector((state) => state.auth.user?.id);
  const currentUserRoles = useAppSelector((state) => state.auth.user?.roles) || [];
  const isResponderRole = currentUserRoles.includes('RESPONDER');

  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const {
    incidentResponders,
    fetchIncidentDetails,
    acceptIncident,
    declineIncident,
    updateStatus,
    resolveIncident,
    cancelIncident,
    isLoading,
  } = useIncidents();

  useEffect(() => {
    if (visible && incident?.id) {
      fetchIncidentDetails(incident.id);
    }
  }, [visible, incident?.id]);

  if (!incident) return null;

  const responders = incidentResponders[incident.id] || [];
  const isCreator = incident.userId === currentUserId;
  const myParticipation = responders.find((r) => r.responderId === currentUserId);
  const isParticipating = !!myParticipation;

  const status = getIncidentStatusMeta(incident.status);
  const isOpen = incident.status !== 'RESOLVED' && incident.status !== 'CANCELLED';
  const canAccept = isResponderRole && !isParticipating && !isCreator;
  const hasActions = isOpen && (canAccept || isParticipating || isCreator);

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
            const ok = await cancelIncident(incident.id);
            if (ok) onClose();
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
            const ok = await resolveIncident(incident.id);
            if (ok) onClose();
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
              <Text style={styles.title}>Alerte #{incident.id.slice(0, 8)}</Text>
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
                {incident.description || "Aucune description détaillée fournie."}
              </Text>
            </View>

            {/* Lieu et dates */}
            <InfoRow
              label="Coordonnées GPS"
              value={`${incident.latitude.toFixed(5)}, ${incident.longitude.toFixed(5)}`}
            />
            <InfoRow
              label="Date du signalement"
              value={new Date(incident.createdAt).toLocaleString('fr-FR')}
            />
            {incident.resolvedAt && (
              <InfoRow
                label="Date de résolution"
                value={new Date(incident.resolvedAt).toLocaleString('fr-FR')}
              />
            )}

            {/* Secouristes */}
            <Text style={[styles.label, styles.respondersLabel]}>
              Secouristes mobilisés ({responders.length})
            </Text>
            {responders.length === 0 ? (
              <Text style={styles.emptyResponders}>
                Aucun secouriste n'a encore accepté cette alerte.
              </Text>
            ) : (
              responders.map((r, index) => {
                const rStatus = getResponderStatusMeta(r.status);
                return (
                  <View
                    key={r.id}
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
                    loading={isLoading}
                    disabled={isLoading}
                    onPress={async () => {
                      const ok = await acceptIncident(incident.id);
                      if (ok) {
                        Alert.alert(
                          "Intervention acceptée",
                          "Rendez-vous sur les lieux de l'urgence."
                        );
                      }
                    }}
                  />
                  <ActionButton
                    variant="text"
                    label="Décliner"
                    disabled={isLoading}
                    onPress={async () => {
                      await declineIncident(incident.id);
                      onClose();
                    }}
                  />
                </>
              )}

              {/* Secouriste : intervention en cours */}
              {myParticipation && (
                <>
                  <Text style={styles.actionsLabel}>Votre intervention</Text>

                  {myParticipation.status === 'ACCEPTED' && (
                    <ActionButton
                      label="Je suis en route"
                      loading={isLoading}
                      disabled={isLoading}
                      onPress={() => updateStatus(incident.id, 'EN_ROUTE')}
                    />
                  )}

                  {myParticipation.status === 'EN_ROUTE' && (
                    <ActionButton
                      label="Je suis arrivé sur place"
                      loading={isLoading}
                      disabled={isLoading}
                      onPress={() => updateStatus(incident.id, 'ARRIVED')}
                    />
                  )}

                  {myParticipation.status === 'ARRIVED' && (
                    <ActionButton
                      label="Clôturer / Résolu"
                      loading={isLoading}
                      disabled={isLoading}
                      onPress={handleResolve}
                    />
                  )}

                  {myParticipation.status !== 'WITHDRAWN' && (
                    <ActionButton
                      variant="danger"
                      label="Se désister de l'intervention"
                      disabled={isLoading}
                      onPress={() => updateStatus(incident.id, 'WITHDRAWN')}
                    />
                  )}
                </>
              )}

              {/* Créateur de l'alerte */}
              {isCreator && (
                <>
                  <ActionButton
                    label="Marquer comme résolu"
                    loading={isLoading}
                    disabled={isLoading}
                    onPress={handleResolve}
                  />
                  <ActionButton
                    variant="danger"
                    label="Annuler cette alerte"
                    disabled={isLoading}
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

  // Secouristes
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
});