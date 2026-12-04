import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppSelector } from '@/src/core/redux/hooks';
import ToastService from '@/src/core/components/ToastService';
import AuthApis, { SessionDto } from '@/src/features/authentification/apis/AuthApis';
import { useLogout } from '@/src/features/authentification/hooks/useLogout';
import NotificationPreferencesSection from '@/src/features/notifications/presentation/components/NotificationPreferencesSection';
import DemoModeSetupContent from '@/src/features/demo/presentation/components/DemoModeSetupContent';

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#6B7280',
  placeholder: '#9AA1AE',
  line: '#E6E8EC',
};

type RowProps = {
  title: string;
  subtitle?: string | null;
  actionLabel?: string;
  onAction?: () => void;
  actionLoading?: boolean;
  actionDisabled?: boolean;
  last?: boolean;
};

function Row({
  title,
  subtitle,
  actionLabel,
  onAction,
  actionLoading,
  actionDisabled,
  last,
}: RowProps) {
  return (
    <View style={[styles.row, !last && styles.rowDivider]}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.rowSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <TouchableOpacity
          onPress={onAction}
          disabled={actionDisabled}
          hitSlop={10}
          accessibilityRole="button"
        >
          {actionLoading ? (
            <ActivityIndicator size="small" color={COLORS.signal} />
          ) : (
            <Text style={styles.rowAction}>{actionLabel}</Text>
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export default function ProfileScreen() {
  const user = useAppSelector((state) => state.auth.user);
  const demoConfig = useAppSelector((state) => state.demo);
  const { logout, logoutAll, isLoading } = useLogout();
  const [sessions, setSessions] = useState<SessionDto[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [isModeModalOpen, setIsModeModalOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    AuthApis.getActiveSessions()
      .then((list) => {
        if (mounted) setSessions(list);
      })
      .catch(() => {
        // ignore quietly on initial load
      })
      .finally(() => {
        if (mounted) setLoadingSessions(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleRevokeSession = (session: SessionDto) => {
    Alert.alert(
      'Révoquer cette session ?',
      `L'appareil "${session.deviceName || session.deviceId}" sera déconnecté.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Révoquer',
          style: 'destructive',
          onPress: async () => {
            setRevokingId(session.id);
            try {
              await AuthApis.revokeSession(session.id);
              setSessions((prev) => prev.filter((s) => s.id !== session.id));
              ToastService.success('Session révoquée.');
            } catch (err: any) {
              ToastService.error(err?.message || 'Impossible de révoquer la session.');
            } finally {
              setRevokingId(null);
            }
          },
        },
      ]
    );
  };

  const handleLogoutConfirm = () => {
    Alert.alert(
      'Se déconnecter ?',
      'Vous devrez saisir à nouveau vos identifiants pour accéder à ResQNow.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Se déconnecter',
          style: 'destructive',
          onPress: () => logout(),
        },
      ]
    );
  };

  const handleLogoutAllConfirm = () => {
    Alert.alert(
      'Déconnecter tous les appareils ?',
      'Toutes vos sessions actives sur tous vos appareils seront immédiatement révoquées.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Tout déconnecter',
          style: 'destructive',
          onPress: () => logoutAll(),
        },
      ]
    );
  };

  const displayName = user?.fullName || 'Utilisateur ResQNow';
  const initial = user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'U';

  const isDemo = demoConfig.mode === 'DEMO';
  const locationSubtitle =
    isDemo && demoConfig.initialPosition
      ? `Départ : ${demoConfig.initialPosition.latitude.toFixed(5)}, ${demoConfig.initialPosition.longitude.toFixed(5)}`
      : null;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {displayName}
        </Text>
        {user?.email ? (
          <Text style={styles.email} numberOfLines={1}>
            {user.email}
          </Text>
        ) : null}
      </View>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Row
            title="Téléphone d'urgence"
            subtitle={user?.phoneNumber || 'Non renseigné'}
            last
          />

          <Text style={styles.sectionTitle}>Localisation</Text>
          <Row
            title={isDemo ? 'Simulation (DEMO)' : 'GPS réel'}
            subtitle={locationSubtitle}
            actionLabel="Modifier"
            onAction={() => setIsModeModalOpen(true)}
            last
          />

          <NotificationPreferencesSection />

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitleInline}>Sessions actives</Text>
            {loadingSessions ? <ActivityIndicator size="small" color={COLORS.signal} /> : null}
          </View>

          {sessions.length === 0 && !loadingSessions ? (
            <Text style={styles.empty}>Aucune autre session active.</Text>
          ) : (
            sessions.map((session, idx) => (
              <Row
                key={session.id}
                title={session.deviceName || session.deviceId}
                subtitle={`${session.platform || 'Appareil'}, ${new Date(
                  session.lastUsedAt || session.createdAt
                ).toLocaleDateString('fr-FR')}`}
                actionLabel="Révoquer"
                onAction={() => handleRevokeSession(session)}
                actionLoading={revokingId === session.id}
                actionDisabled={revokingId === session.id}
                last={idx === sessions.length - 1}
              />
            ))
          )}

          <View style={styles.footer}>
            <TouchableOpacity
              onPress={handleLogoutConfirm}
              disabled={isLoading}
              style={[styles.logoutBtn, isLoading && styles.disabled]}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <Text style={styles.logoutText}>
                {isLoading ? 'Déconnexion…' : 'Se déconnecter'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleLogoutAllConfirm}
              disabled={isLoading}
              style={[styles.logoutAllBtn, isLoading && styles.disabled]}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <Text style={styles.logoutAllText}>Déconnecter tous les appareils</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>

      <Modal
        visible={isModeModalOpen}
        animationType="slide"
        onRequestClose={() => setIsModeModalOpen(false)}
      >
        <DemoModeSetupContent isModal onClose={() => setIsModeModalOpen(false)} />
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.signal,
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 28,
  },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  avatarText: {
    fontSize: 30,
    fontWeight: '800',
    color: COLORS.signal,
  },
  name: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  email: {
    marginTop: 4,
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
  },
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 32,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 14,
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.line,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
  },
  rowSubtitle: {
    marginTop: 2,
    fontSize: 14,
    color: COLORS.muted,
  },
  rowAction: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.signal,
  },
  sectionTitle: {
    marginTop: 28,
    marginBottom: 2,
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
  },
  sectionHeader: {
    marginTop: 28,
    marginBottom: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleInline: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
  },
  empty: {
    paddingVertical: 14,
    fontSize: 14,
    color: COLORS.muted,
  },
  footer: {
    marginTop: 36,
    alignItems: 'center',
    gap: 4,
  },
  logoutBtn: {
    height: 48,
    alignSelf: 'stretch',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.signal,
  },
  logoutAllBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutAllText: {
    fontSize: 14,
    color: COLORS.muted,
  },
  disabled: {
    opacity: 0.6,
  },
});