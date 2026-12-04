import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ToastService from '@/src/core/components/ToastService';
import { useNotificationPreferences } from '../../hooks/useNotificationPreferences';
import PushNotificationService from '../../services/PushNotificationService';

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  line: '#E6E8EC',
  soft: '#F8F9FB',
};

type ToggleRowProps = {
  label: string;
  description: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (val: boolean) => void;
  last?: boolean;
};

function ToggleRow({
  label,
  description,
  value,
  disabled,
  onValueChange,
  last,
}: ToggleRowProps) {
  return (
    <View style={[styles.toggleRow, !last && styles.divider]}>
      <View style={styles.toggleText}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={styles.toggleDescription}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: '#D1D5DB', true: '#FCA5A5' }}
        thumbColor={value ? COLORS.signal : '#F3F4F6'}
      />
    </View>
  );
}

export default function NotificationPreferencesSection() {
  const { preferences, isLoading, isSaving, togglePreference } = useNotificationPreferences();
  const [isRegistering, setIsRegistering] = useState(false);

  const handleReactivatePush = async () => {
    setIsRegistering(true);
    try {
      const status = await PushNotificationService.registerForPushNotifications();
      if (status.state === 'registered') {
        ToastService.success('Notifications push activées sur cet appareil.');
      } else {
        ToastService.info(status.error || 'Notifications push non disponibles sur cet appareil.');
      }
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Notifications push</Text>
        {isLoading || isSaving ? <ActivityIndicator size="small" color={COLORS.signal} /> : null}
      </View>

      <View style={styles.card}>
        <ToggleRow
          label="Mises à jour d'incidents"
          description="Création, résolution et annulation de vos alertes SOS"
          value={preferences.incident_updates}
          disabled={isLoading || isSaving}
          onValueChange={(v) => togglePreference('incident_updates', v)}
        />
        <ToggleRow
          label="Alertes SOS à proximité"
          description="Signalements urgents autour de vous (secouristes)"
          value={preferences.dispatch_alerts}
          disabled={isLoading || isSaving}
          onValueChange={(v) => togglePreference('dispatch_alerts', v)}
        />
        <ToggleRow
          label="Suivi des secouristes"
          description="Acceptation, trajet en cours et arrivée sur place"
          value={preferences.responder_updates}
          disabled={isLoading || isSaving}
          onValueChange={(v) => togglePreference('responder_updates', v)}
        />
        <ToggleRow
          label="Alertes système"
          description="Informations de sécurité et notifications de compte"
          value={preferences.system_alerts}
          disabled={isLoading || isSaving}
          onValueChange={(v) => togglePreference('system_alerts', v)}
          last
        />
      </View>

      <TouchableOpacity
        style={styles.syncButton}
        onPress={handleReactivatePush}
        disabled={isRegistering}
        activeOpacity={0.7}
      >
        <Ionicons name="notifications-outline" size={18} color={COLORS.ink} />
        <Text style={styles.syncButtonText}>
          {isRegistering
            ? 'Enregistrement de l’appareil…'
            : 'Synchroniser cet appareil pour les push'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  card: {
    backgroundColor: COLORS.soft,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingHorizontal: 14,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    gap: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  toggleText: {
    flex: 1,
  },
  toggleLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  toggleDescription: {
    marginTop: 2,
    fontSize: 12,
    color: COLORS.muted,
    lineHeight: 16,
  },
  syncButton: {
    marginTop: 10,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  syncButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
  },
});
