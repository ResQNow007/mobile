import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useAdmin } from '../../hooks/useAdmin';
import { AdminUser } from '../../models/AdminModels';
import { useAppSelector } from '@/src/core/redux/hooks';

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  placeholder: '#9AA1AE',
  line: '#E6E8EC',
  field: '#F3F4F6',
  ok: '#1F9D6B',
  warn: '#C77700',
};

const AVAILABLE_ROLES = [
  {
    key: 'USER',
    label: 'Utilisateur (USER)',
    desc: 'Accès standard aux alertes et aux secours',
  },
  {
    key: 'RESPONDER',
    label: 'Secouriste (RESPONDER)',
    desc: "Réception des interventions d'urgence",
  },
  {
    key: 'ADMIN',
    label: 'Administrateur (ADMIN)',
    desc: 'Gestion des rôles et contrôle global',
  },
];

type FilterType = 'ALL' | 'USER' | 'RESPONDER' | 'ADMIN' | 'SUSPENDED';

const PAGE_SIZE = 20;

const FILTERS: { key: FilterType; label: string }[] = [
  { key: 'ALL', label: 'Tous' },
  { key: 'USER', label: 'Utilisateurs' },
  { key: 'RESPONDER', label: 'Secouristes' },
  { key: 'ADMIN', label: 'Admins' },
  { key: 'SUSPENDED', label: 'Suspendus' },
];

const getAccountStatusMeta = (status: AdminUser['accountStatus']) => {
  if (status === 'ACTIVE') return { label: 'Actif', color: COLORS.ok };
  if (status === 'SUSPENDED') return { label: 'Suspendu', color: COLORS.warn };
  return { label: 'Banni', color: COLORS.signal };
};

export default function UserManagementScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const initialFilter = route.params?.initialRoleFilter as FilterType | undefined;

  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const currentLoggedInUser = useAppSelector((state) => state.auth.user);
  const {
    users,
    isLoadingUsers,
    isUpdating,
    fetchUsers,
    updateUserRoles,
    suspendUser,
    reactivateUser,
    banUser,
  } = useAdmin();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterType>(
    initialFilter || 'ALL'
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Edit Modal State
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<Set<string>>(new Set());
  const [isModalVisible, setIsModalVisible] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Open Edit Modal
  const handleOpenEdit = (user: AdminUser) => {
    setSelectedUser(user);
    setSelectedRoles(new Set(user.roles || ['USER']));
    setIsModalVisible(true);
  };

  const handleToggleRole = (roleKey: string) => {
    setSelectedRoles((prev) => {
      const next = new Set(prev);
      if (next.has(roleKey)) {
        // Prevent removing the last role
        if (next.size <= 1) {
          Alert.alert(
            'Action impossible',
            'Un utilisateur doit posséder au moins un rôle.'
          );
          return next;
        }
        next.delete(roleKey);
      } else {
        next.add(roleKey);
      }
      return next;
    });
  };

  const handleSaveRoles = () => {
    if (!selectedUser) return;
    if (selectedUser.id === currentLoggedInUser?.id) {
      Alert.alert(
        'Action refusée',
        'Vous ne pouvez pas modifier vos propres rôles.'
      );
      return;
    }

    const nextRoles = Array.from(selectedRoles);
    Alert.alert(
      'Confirmer la modification des rôles ?',
      `Attribuer les rôles [${nextRoles.join(', ')}] à ${selectedUser.fullName || selectedUser.email} ? Ses sessions actives seront révoquées.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          onPress: async () => {
            try {
              await updateUserRoles(selectedUser.id, nextRoles);
              setIsModalVisible(false);
            } catch {
              // Error is notified inside hook
            }
          },
        },
      ]
    );
  };

  const handleBanUser = (user: AdminUser) => {
    if (user.id === currentLoggedInUser?.id) {
      Alert.alert(
        'Action refusée',
        'Vous ne pouvez pas bannir votre propre compte administrateur.'
      );
      return;
    }

    Alert.alert(
      'Bannir définitivement ce compte ?',
      `L'utilisateur ${user.fullName || user.email} sera définitivement banni et ses sessions seront révoquées.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Bannir',
          style: 'destructive',
          onPress: async () => {
            try {
              await banUser(user.id);
              if (selectedUser?.id === user.id) {
                setSelectedUser((prev) =>
                  prev ? { ...prev, accountStatus: 'BANNED' } : null
                );
              }
            } catch {
              // Error notified inside hook
            }
          },
        },
      ]
    );
  };

  const handleSuspendToggle = (user: AdminUser) => {
    if (user.id === currentLoggedInUser?.id) {
      Alert.alert(
        'Action refusée',
        'Vous ne pouvez pas suspendre ou modifier votre propre compte administrateur.'
      );
      return;
    }

    if (user.accountStatus === 'ACTIVE') {
      Alert.alert(
        'Suspendre le compte ?',
        `L'utilisateur ${user.fullName || user.email} ne pourra plus se connecter jusqu'à réactivation.`,
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Suspendre',
            style: 'destructive',
            onPress: async () => {
              await suspendUser(user.id, 'Action administrative');
              if (selectedUser?.id === user.id) {
                setSelectedUser((prev) =>
                  prev ? { ...prev, accountStatus: 'SUSPENDED' } : null
                );
              }
            },
          },
        ]
      );
    } else {
      Alert.alert(
        'Réactiver le compte ?',
        `L'utilisateur ${user.fullName || user.email} pourra de nouveau accéder à l'application.`,
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Réactiver',
            style: 'default',
            onPress: async () => {
              await reactivateUser(user.id);
              if (selectedUser?.id === user.id) {
                setSelectedUser((prev) =>
                  prev ? { ...prev, accountStatus: 'ACTIVE' } : null
                );
              }
            },
          },
        ]
      );
    }
  };

  // Filter and search logic
  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      // Filter by role or status
      if (activeFilter === 'SUSPENDED') {
        if (user.accountStatus === 'ACTIVE') return false;
      } else if (activeFilter !== 'ALL') {
        const hasRole = user.roles?.some(
          (r) => r.toUpperCase() === activeFilter
        );
        if (!hasRole) return false;
      }

      // Filter by query
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const matchName = user.fullName?.toLowerCase().includes(q);
      const matchEmail = user.email?.toLowerCase().includes(q);
      const matchPhone = user.phoneNumber?.includes(q);
      return matchName || matchEmail || matchPhone;
    });
  }, [users, activeFilter, searchQuery]);

  const paginatedUsers = useMemo(
    () => filteredUsers.slice(0, visibleCount),
    [filteredUsers, visibleCount]
  );
  const hasMoreUsers = paginatedUsers.length < filteredUsers.length;

  const renderUserItem = ({ item }: { item: AdminUser }) => {
    const isMe = item.id === currentLoggedInUser?.id;
    const initial = item.fullName
      ? item.fullName.charAt(0).toUpperCase()
      : item.email
      ? item.email.charAt(0).toUpperCase()
      : 'U';
    const status = getAccountStatusMeta(item.accountStatus);
    const rolesText =
      item.roles && item.roles.length > 0 ? item.roles.join(' · ') : 'USER';

    return (
      <TouchableOpacity
        style={styles.userRow}
        onPress={() => handleOpenEdit(item)}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel={`Modifier ${item.fullName || item.email}`}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>

        <View style={styles.userInfo}>
          <View style={styles.userNameRow}>
            <Text style={styles.userName} numberOfLines={1}>
              {item.fullName || 'Utilisateur sans nom'}
            </Text>
            {isMe ? (
              <View style={styles.mePill}>
                <Text style={styles.mePillText}>Vous</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.userEmail} numberOfLines={1}>
            {item.email}
          </Text>
          {item.phoneNumber ? (
            <Text style={styles.userEmail} numberOfLines={1}>
              {item.phoneNumber}
            </Text>
          ) : null}
          <View style={styles.metaRow}>
            <View style={[styles.statusDot, { backgroundColor: status.color }]} />
            <Text style={[styles.statusText, { color: status.color }]}>
              {status.label}
            </Text>
            <Text style={styles.rolesText} numberOfLines={1}>
              · {rolesText}
            </Text>
          </View>
        </View>

        <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      {/* En-tête rouge */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.headerTitles}>
          <Text style={styles.headerTitle}>Utilisateurs</Text>
          <Text style={styles.headerSubtitle}>
            {filteredUsers.length} résultat{filteredUsers.length > 1 ? 's' : ''}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.refreshButton}
          onPress={() => fetchUsers()}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Actualiser"
        >
          {isLoadingUsers ? (
            <ActivityIndicator size="small" color={COLORS.signal} />
          ) : (
            <Ionicons name="reload" size={20} color={COLORS.signal} />
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.sheet}>
        {/* Recherche */}
        <View style={styles.searchWrap}>
          <View style={[styles.searchBar, searchFocused && styles.searchBarFocused]}>
            <Ionicons name="search" size={20} color={COLORS.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Nom, e-mail ou téléphone"
              placeholderTextColor={COLORS.placeholder}
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                setVisibleCount(PAGE_SIZE);
              }}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  setVisibleCount(PAGE_SIZE);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel="Effacer la recherche"
              >
                <Ionicons name="close-circle" size={20} color={COLORS.placeholder} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Filtres */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filtersScroll}
          contentContainerStyle={styles.filtersContent}
          keyboardShouldPersistTaps="handled"
        >
          {FILTERS.map((f) => {
            const active = activeFilter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => {
                  setActiveFilter(f.key);
                  setVisibleCount(PAGE_SIZE);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {f.key === 'ALL' ? `${f.label} (${users.length})` : f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Liste */}
        <FlatList
          data={paginatedUsers}
          keyExtractor={(item) => item.id}
          renderItem={renderUserItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshControl={
            <RefreshControl
              refreshing={isLoadingUsers}
              onRefresh={() => {
                fetchUsers();
              }}
              tintColor={COLORS.signal}
              colors={[COLORS.signal]}
            />
          }
          ListFooterComponent={
            hasMoreUsers ? (
              <TouchableOpacity
                style={styles.loadMoreBtn}
                onPress={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                accessibilityRole="button"
              >
                <Text style={styles.loadMoreText}>
                  Afficher plus ({filteredUsers.length - paginatedUsers.length} restants)
                </Text>
              </TouchableOpacity>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>Aucun utilisateur trouvé</Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery
                  ? 'Essayez de modifier votre terme de recherche.'
                  : 'Aucun utilisateur ne correspond à ce filtre.'}
              </Text>
            </View>
          }
        />
      </View>

      {/* Modale : rôles et statut du compte */}
      <Modal
        visible={isModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setIsModalVisible(false)}
            disabled={isUpdating}
            accessibilityLabel="Fermer"
          />

          <View style={[styles.modalCard, { maxHeight: windowHeight * 0.9 }]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderText}>
                <Text style={styles.modalTitle}>Modifier les privilèges</Text>
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  {selectedUser?.fullName || selectedUser?.email}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsModalVisible(false)}
                style={styles.modalCloseBtn}
                disabled={isUpdating}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Fermer"
              >
                <Ionicons name="close" size={22} color={COLORS.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.sectionLabel}>Rôles accordés</Text>
              {AVAILABLE_ROLES.map((role, index) => {
                const isSelected = selectedRoles.has(role.key);
                return (
                  <TouchableOpacity
                    key={role.key}
                    style={[
                      styles.roleRow,
                      index < AVAILABLE_ROLES.length - 1 && styles.roleRowDivider,
                    ]}
                    onPress={() => handleToggleRole(role.key)}
                    activeOpacity={0.6}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isSelected }}
                  >
                    <View style={styles.roleInfo}>
                      <Text style={[styles.roleLabel, isSelected && styles.roleLabelActive]}>
                        {role.label}
                      </Text>
                      <Text style={styles.roleDesc}>{role.desc}</Text>
                    </View>
                    <View style={[styles.checkbox, isSelected && styles.checkboxActive]}>
                      {isSelected ? (
                        <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })}

              {/* Statut du compte (Suspendre / Réactiver / Bannir) */}
              {selectedUser && selectedUser.id !== currentLoggedInUser?.id ? (
                <View style={styles.accountSection}>
                  <Text style={styles.sectionLabel}>Statut du compte</Text>
                  <TouchableOpacity
                    style={[styles.accountBtn, isUpdating && styles.btnDisabled]}
                    onPress={() => handleSuspendToggle(selectedUser)}
                    disabled={isUpdating}
                    activeOpacity={0.6}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        styles.accountBtnText,
                        selectedUser.accountStatus === 'ACTIVE' && styles.accountBtnTextDanger,
                      ]}
                    >
                      {selectedUser.accountStatus === 'ACTIVE'
                        ? 'Suspendre ce compte'
                        : 'Réactiver ce compte'}
                    </Text>
                  </TouchableOpacity>
                  {selectedUser.accountStatus !== 'BANNED' ? (
                    <TouchableOpacity
                      style={[styles.accountBtn, isUpdating && styles.btnDisabled]}
                      onPress={() => handleBanUser(selectedUser)}
                      disabled={isUpdating}
                      activeOpacity={0.6}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.accountBtnText, styles.accountBtnTextDanger]}>
                        Bannir définitivement ce compte
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>

            <View style={[styles.modalFooter, { paddingBottom: insets.bottom + 16 }]}>
              <TouchableOpacity
                style={[styles.saveBtn, isUpdating && styles.btnDisabled]}
                onPress={handleSaveRoles}
                disabled={isUpdating}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                {isUpdating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Enregistrer</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setIsModalVisible(false)}
                disabled={isUpdating}
                activeOpacity={0.6}
                accessibilityRole="button"
              >
                <Text style={styles.cancelBtnText}>Annuler</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    gap: 8,
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 28,
  },
  backButton: {
    width: 40,
    height: 40,
    marginLeft: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: {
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
    marginTop: 2,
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

  // Recherche
  searchWrap: {
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: COLORS.field,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  searchBarFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: COLORS.ink,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: 16,
    color: COLORS.ink,
  },

  // Filtres
  filtersScroll: {
    flexGrow: 0,
  },
  filtersContent: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 8,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.field,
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

  // Liste
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    flexGrow: 1,
  },
  separator: {
    height: 1,
    backgroundColor: COLORS.line,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 16,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  userInfo: {
    flex: 1,
  },
  userNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  userName: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
  },
  mePill: {
    backgroundColor: COLORS.field,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  mePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  userEmail: {
    marginTop: 2,
    fontSize: 14,
    color: COLORS.muted,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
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
  rolesText: {
    flexShrink: 1,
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

  // Modale
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(22, 24, 29, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 8,
  },
  modalHeaderText: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.6,
  },
  modalSubtitle: {
    marginTop: 4,
    fontSize: 15,
    color: COLORS.muted,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  modalScrollContent: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 16,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.muted,
    marginTop: 8,
    marginBottom: 2,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 16,
  },
  roleRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  roleInfo: {
    flex: 1,
  },
  roleLabel: {
    fontSize: 16,
    color: COLORS.ink,
  },
  roleLabelActive: {
    fontWeight: '700',
  },
  roleDesc: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.muted,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#C9CDD4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  accountSection: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  accountBtn: {
    height: 48,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  accountBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
  },
  accountBtnTextDanger: {
    color: COLORS.signal,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  loadMoreBtn: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: COLORS.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  modalFooter: {
    paddingHorizontal: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    backgroundColor: '#FFFFFF',
  },
  saveBtn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cancelBtn: {
    height: 48,
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.muted,
  },
});