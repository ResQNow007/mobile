import React from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppSelector } from '@/src/core/redux/hooks';
import { useLogout } from '@/src/features/authentification/hooks/useLogout';

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  placeholder: '#9AA1AE',
  line: '#E6E8EC',
};

type InfoRowProps = {
  label: string;
  value?: string | null;
  hint?: string;
  last?: boolean;
};

function InfoRow({ label, value, hint, last }: InfoRowProps) {
  return (
    <View style={[styles.row, !last && styles.rowDivider]}>
      <Text style={styles.rowLabel}>{label}</Text>
      {value ? (
        <Text style={styles.rowValue}>{value}</Text>
      ) : (
        <Text style={styles.rowEmpty}>Non renseigné</Text>
      )}
      {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
    </View>
  );
}

export default function ProfileScreen() {
  const user = useAppSelector((state) => state.auth.user);
  const { logout, isLoading } = useLogout();

  const handleLogoutConfirm = () => {
    Alert.alert(
      "Se déconnecter ?",
      "Vous devrez saisir à nouveau vos identifiants pour accéder à ResQNow.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Se déconnecter",
          style: "destructive",
          onPress: () => logout(),
        },
      ]
    );
  };

  const displayName = user?.fullName || 'Utilisateur ResQNow';
  const initial = user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'U';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      {/* En-tête : avatar et nom */}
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
          <InfoRow label="Adresse e-mail" value={user?.email} />
          <InfoRow
            label="Téléphone d'urgence"
            value={user?.phoneNumber}
            hint="Les secours pourront vous joindre sur ce numéro."
          />
          <InfoRow label="Rôle" value={user?.roles?.join(', ') || 'USER'} last />

          <TouchableOpacity
            style={[styles.logoutButton, isLoading && styles.logoutButtonDisabled]}
            onPress={handleLogoutConfirm}
            disabled={isLoading}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <Ionicons name="log-out-outline" size={20} color={COLORS.signal} />
            <Text style={styles.logoutButtonText}>
              {isLoading ? "Déconnexion en cours…" : "Se déconnecter"}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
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
    paddingTop: 16,
    paddingBottom: 24,
  },
  row: {
    paddingVertical: 16,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  rowLabel: {
    fontSize: 13,
    color: COLORS.muted,
    marginBottom: 4,
  },
  rowValue: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
  },
  rowEmpty: {
    fontSize: 16,
    color: COLORS.placeholder,
  },
  rowHint: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.muted,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    marginTop: 24,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  logoutButtonDisabled: {
    opacity: 0.6,
  },
  logoutButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.signal,
  },
});
