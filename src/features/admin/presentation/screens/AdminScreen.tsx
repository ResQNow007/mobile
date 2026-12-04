import React, { useCallback } from 'react';
import {
  ActivityIndicator,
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
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { APP_ROUTES } from '@/src/core/constants/appRoutes';
import { useAdmin } from '../../hooks/useAdmin';
import { useAppSelector } from '@/src/core/redux/hooks';
import { useRescueZones } from '@/src/features/rescueZones/hooks/useRescueZones';

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  line: '#E6E8EC',
};

type StatCellProps = {
  index: number;
  title: string;
  count: number | string;
  subtitle: string;
  onPress?: () => void;
};

function StatCell({ index, title, count, subtitle, onPress }: StatCellProps) {
  const isLeft = index % 2 === 0;
  const isTopRow = index < 2;

  return (
    <TouchableOpacity
      activeOpacity={onPress ? 0.6 : 1}
      onPress={onPress}
      style={[
        styles.statCell,
        isLeft ? styles.statCellLeft : styles.statCellRight,
        isTopRow && styles.statCellDivider,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${title} : ${count}`}
    >
      <Text style={styles.statCount}>{count}</Text>
      <Text style={styles.statTitle}>{title}</Text>
      <Text style={styles.statSubtitle}>{subtitle}</Text>
    </TouchableOpacity>
  );
}

type ActionItemProps = {
  title: string;
  subtitle: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  badge?: string;
  last?: boolean;
  onPress: () => void;
};

function ActionItem({ title, subtitle, icon, badge, last, onPress }: ActionItemProps) {
  return (
    <TouchableOpacity
      activeOpacity={0.6}
      style={[styles.actionItem, !last && styles.actionItemDivider]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={24} color={COLORS.ink} />
      <View style={styles.actionContent}>
        <View style={styles.actionHeaderRow}>
          <Text style={styles.actionTitle}>{title}</Text>
          {badge ? <Text style={styles.actionBadge}>{badge}</Text> : null}
        </View>
        <Text style={styles.actionSubtitle}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
    </TouchableOpacity>
  );
}

export default function AdminScreen() {
  const navigation = useNavigation<any>();
  const currentUser = useAppSelector((state) => state.auth.user);
  const { stats, isLoadingStats, fetchStats } = useAdmin();
  const { zones, isLoading: isLoadingZones, fetchZones } = useRescueZones();

  useFocusEffect(
    useCallback(() => {
      fetchStats();
      fetchZones({ silent: true });
    }, [fetchStats, fetchZones])
  );

  const onRefresh = () => {
    fetchStats();
    fetchZones({ silent: true });
  };

  const handleNavigateUsers = (initialRoleFilter?: string) => {
    navigation.navigate(APP_ROUTES.admin.users, { initialRoleFilter });
  };

  const handleNavigateZones = () => {
    navigation.navigate(APP_ROUTES.admin.zones);
  };

  const loading = '…';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      {/* En-tête rouge */}
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Tableau de bord</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {currentUser?.email || 'admin@resqnow.org'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.refreshButton}
          onPress={onRefresh}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Actualiser"
        >
          {isLoadingStats ? (
            <ActivityIndicator size="small" color={COLORS.signal} />
          ) : (
            <Ionicons name="reload" size={20} color={COLORS.signal} />
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isLoadingStats}
              onRefresh={onRefresh}
              tintColor={COLORS.signal}
              colors={[COLORS.signal]}
            />
          }
        >
          {/* Chiffres clés */}
          <Text style={styles.sectionTitle}>Vue d&apos;ensemble</Text>
          <View style={styles.statsGrid}>
            <StatCell
              index={0}
              title="Utilisateurs"
              count={stats ? stats.regularUsers : loading}
              subtitle="Citoyens actifs"
              onPress={() => handleNavigateUsers('USER')}
            />
            <StatCell
              index={1}
              title="Secouristes"
              count={stats ? stats.responders : loading}
              subtitle="Équipes d'urgence"
              onPress={() => handleNavigateUsers('RESPONDER')}
            />
            <StatCell
              index={2}
              title="Admins"
              count={stats ? stats.admins : loading}
              subtitle="Gestionnaires"
              onPress={() => handleNavigateUsers('ADMIN')}
            />
            <StatCell
              index={3}
              title="Total des comptes"
              count={stats ? stats.totalUsers : loading}
              subtitle="Tous les utilisateurs"
              onPress={() => handleNavigateUsers()}
            />
          </View>

          {/* Gestion */}
          <Text style={[styles.sectionTitle, styles.sectionTitleSpaced]}>
            Administration
          </Text>
          <View>
            <ActionItem
              title="Gérer les utilisateurs"
              subtitle="Consulter la liste complète, attribuer les rôles, suspendre ou réactiver un compte."
              icon="people-outline"
              badge={stats ? `${stats.totalUsers} comptes` : undefined}
              onPress={() => handleNavigateUsers()}
            />
            <ActionItem
              title="Gérer les zones"
              subtitle="Délimiter des zones de secours sur la carte, définir leur niveau de risque ou les désactiver."
              icon="map-outline"
              badge={
                isLoadingZones
                  ? undefined
                  : `${zones.length} zone${zones.length > 1 ? 's' : ''}`
              }
              last
              onPress={handleNavigateZones}
            />
          </View>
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
  headerTitle: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.8,
  },
  headerSubtitle: {
    marginTop: 4,
    fontSize: 15,
    color: 'rgba(255,255,255,0.85)',
  },
  refreshButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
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
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 36,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.muted,
    marginBottom: 8,
  },
  sectionTitleSpaced: {
    marginTop: 32,
    marginBottom: 0,
  },

  // Chiffres clés
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  statCell: {
    width: '50%',
    paddingVertical: 18,
  },
  statCellLeft: {
    paddingRight: 16,
    borderRightWidth: 1,
    borderRightColor: COLORS.line,
  },
  statCellRight: {
    paddingLeft: 20,
  },
  statCellDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  statCount: {
    fontSize: 36,
    lineHeight: 42,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  statTitle: {
    marginTop: 2,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
  },
  statSubtitle: {
    marginTop: 2,
    fontSize: 13,
    color: COLORS.muted,
  },

  // Actions
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 18,
  },
  actionItemDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  actionContent: {
    flex: 1,
  },
  actionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  actionTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
  },
  actionBadge: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
  },
  actionSubtitle: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.muted,
  },
});