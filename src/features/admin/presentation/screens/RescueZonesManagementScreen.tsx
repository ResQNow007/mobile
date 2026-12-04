import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { APP_ROUTES } from '@/src/core/constants/appRoutes';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import {
  extractExteriorVertices,
  GeoJsonPolygon,
  RescueZoneResponse,
  RISK_LEVEL_LIST,
  RISK_LEVEL_META,
  RiskLevel,
} from '@/src/features/rescueZones/models/RescueZoneModels';
import { useRescueZones } from '@/src/features/rescueZones/hooks/useRescueZones';
import {
  acknowledgeReopenForm,
  clearZoneDraft,
  setFocusedZoneId,
  startMapPolygonPicker,
} from '@/src/features/rescueZones/presentation/redux/rescueZoneSlice';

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

type ZoneFilterType = 'ALL' | 'ACTIVE' | 'INACTIVE' | RiskLevel;

const FILTERS: { key: ZoneFilterType; label: string }[] = [
  { key: 'ALL', label: 'Toutes' },
  { key: 'ACTIVE', label: 'Actives' },
  { key: 'INACTIVE', label: 'Désactivées' },
  { key: 'CRITICAL', label: 'Critique' },
  { key: 'HIGH', label: 'Élevé' },
  { key: 'MEDIUM', label: 'Moyen' },
  { key: 'LOW', label: 'Faible' },
];

export default function RescueZonesManagementScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const zoneDraft = useAppSelector((state) => state.rescueZones.zoneDraft);
  const {
    zones,
    isLoading,
    isSaving,
    fetchZones,
    createZone,
    updateZone,
    deactivateZone,
    activateZone,
  } = useRescueZones();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeFilter, setActiveFilter] = useState<ZoneFilterType>('ALL');

  // Form modal state
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [formMode, setFormMode] = useState<'CREATE' | 'EDIT'>('CREATE');
  const [editingZoneId, setEditingZoneId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [riskLevel, setRiskLevel] = useState<RiskLevel>('MEDIUM');
  const [description, setDescription] = useState('');
  const [geometry, setGeometry] = useState<GeoJsonPolygon | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      fetchZones();
    }, [fetchZones])
  );

  // Reopen form automatically when returning from MapScreen polygon picker
  useEffect(() => {
    if (!zoneDraft?.shouldReopenForm) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setFormMode(zoneDraft.mode);
      setEditingZoneId(zoneDraft.editingZoneId);
      setName(zoneDraft.name);
      setRiskLevel(zoneDraft.riskLevel);
      setDescription(zoneDraft.description);
      setGeometry(zoneDraft.geometry);
      setFormError(null);
      setIsFormVisible(true);
      dispatch(acknowledgeReopenForm());
    });
    return () => {
      cancelled = true;
    };
  }, [zoneDraft, dispatch]);

  const openCreateForm = () => {
    dispatch(clearZoneDraft());
    setFormMode('CREATE');
    setEditingZoneId(undefined);
    setName('');
    setRiskLevel('MEDIUM');
    setDescription('');
    setGeometry(null);
    setFormError(null);
    setIsFormVisible(true);
  };

  const openEditForm = useCallback(
    (zone: RescueZoneResponse) => {
      dispatch(clearZoneDraft());
      setFormMode('EDIT');
      setEditingZoneId(zone.id);
      setName(zone.name);
      setRiskLevel(zone.riskLevel);
      setDescription(zone.description || '');
      setGeometry(zone.geometry);
      setFormError(null);
      setIsFormVisible(true);
    },
    [dispatch]
  );

  // Support deep-opening edit form from MapScreen detail modal
  useEffect(() => {
    const editZoneId = route.params?.editZoneId as string | undefined;
    if (!editZoneId || zones.length === 0) return;
    const found = zones.find((z) => z.id === editZoneId);
    if (!found) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      openEditForm(found);
      navigation.setParams({ editZoneId: undefined });
    });
    return () => {
      cancelled = true;
    };
  }, [route.params?.editZoneId, zones, navigation, openEditForm]);

  const closeForm = () => {
    if (isSaving) return;
    setIsFormVisible(false);
    dispatch(clearZoneDraft());
  };

  const handleOpenMapPicker = () => {
    dispatch(
      startMapPolygonPicker({
        mode: formMode,
        editingZoneId,
        name,
        riskLevel,
        description,
        geometry,
      })
    );
    setIsFormVisible(false);
    navigation.navigate(APP_ROUTES.main.map);
  };

  const handleSaveZone = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Le nom de la zone est obligatoire.');
      return;
    }
    if (trimmedName.length > 100) {
      setFormError('Le nom ne doit pas dépasser 100 caractères.');
      return;
    }
    if (!geometry || extractExteriorVertices(geometry).length < 3) {
      setFormError(
        'Veuillez délimiter le polygone de la zone sur la carte (minimum 3 points).'
      );
      return;
    }

    setFormError(null);

    if (formMode === 'CREATE') {
      const created = await createZone({
        name: trimmedName,
        riskLevel,
        description: description.trim() || undefined,
        geometry,
      });
      if (created) {
        setIsFormVisible(false);
        dispatch(clearZoneDraft());
      }
    } else if (editingZoneId) {
      const updated = await updateZone(editingZoneId, {
        name: trimmedName,
        riskLevel,
        description: description.trim() || undefined,
        geometry,
      });
      if (updated) {
        setIsFormVisible(false);
        dispatch(clearZoneDraft());
      }
    }
  };

  const handleToggleActive = (zone: RescueZoneResponse) => {
    if (zone.active) {
      Alert.alert(
        'Désactiver cette zone ?',
        `La zone « ${zone.name} » ne sera plus visible aux secouristes et ne sera plus associée aux nouveaux incidents.`,
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Désactiver',
            style: 'destructive',
            onPress: () => deactivateZone(zone.id),
          },
        ]
      );
    } else {
      Alert.alert(
        'Réactiver cette zone ?',
        `La zone « ${zone.name} » redeviendra active sur la carte et pour le classement des incidents.`,
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Réactiver',
            onPress: () => activateZone(zone.id),
          },
        ]
      );
    }
  };

  const handleShowOnMap = (zone: RescueZoneResponse) => {
    dispatch(setFocusedZoneId(zone.id));
    navigation.navigate(APP_ROUTES.main.map);
  };

  const filteredZones = useMemo(() => {
    return zones.filter((zone) => {
      if (activeFilter === 'ACTIVE' && !zone.active) return false;
      if (activeFilter === 'INACTIVE' && zone.active) return false;
      if (
        (activeFilter === 'LOW' ||
          activeFilter === 'MEDIUM' ||
          activeFilter === 'HIGH' ||
          activeFilter === 'CRITICAL') &&
        zone.riskLevel !== activeFilter
      ) {
        return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return (
        zone.name.toLowerCase().includes(q) ||
        (zone.description || '').toLowerCase().includes(q)
      );
    });
  }, [zones, activeFilter, searchQuery]);

  const vertexCount = extractExteriorVertices(geometry).length;

  const renderZoneItem = ({ item }: { item: RescueZoneResponse }) => {
    const meta = RISK_LEVEL_META[item.riskLevel] ?? RISK_LEVEL_META.MEDIUM;
    const vertices = extractExteriorVertices(item.geometry).length;

    return (
      <View style={styles.zoneCard}>
        <View style={styles.zoneHeaderRow}>
          <View style={styles.zoneTitleWrap}>
            <View style={[styles.riskBadge, { backgroundColor: meta.softBg }]}>
              <View style={[styles.riskDot, { backgroundColor: meta.color }]} />
              <Text style={[styles.riskText, { color: meta.color }]}>
                {meta.label}
              </Text>
            </View>
            <View
              style={[
                styles.statusPill,
                item.active ? styles.statusPillActive : styles.statusPillInactive,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  item.active
                    ? styles.statusPillTextActive
                    : styles.statusPillTextInactive,
                ]}
              >
                {item.active ? 'Active' : 'Désactivée'}
              </Text>
            </View>
          </View>
          <Text style={styles.vertexMeta}>{vertices} sommets</Text>
        </View>

        <Text style={styles.zoneName}>{item.name}</Text>
        {item.description ? (
          <Text style={styles.zoneDesc} numberOfLines={2}>
            {item.description}
          </Text>
        ) : (
          <Text style={styles.zoneDescMuted}>Aucune description</Text>
        )}

        <View style={styles.zoneActionsRow}>
          <TouchableOpacity
            style={styles.zoneActionBtn}
            onPress={() => handleShowOnMap(item)}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <Ionicons name="map-outline" size={16} color={COLORS.ink} />
            <Text style={styles.zoneActionText}>Carte</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.zoneActionBtn}
            onPress={() => openEditForm(item)}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <Ionicons name="create-outline" size={16} color={COLORS.ink} />
            <Text style={styles.zoneActionText}>Modifier</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.zoneActionBtn,
              item.active ? styles.zoneActionDanger : styles.zoneActionOk,
            ]}
            onPress={() => handleToggleActive(item)}
            disabled={isSaving}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <Ionicons
              name={item.active ? 'pause-circle-outline' : 'play-circle-outline'}
              size={16}
              color={item.active ? COLORS.signal : COLORS.ok}
            />
            <Text
              style={[
                styles.zoneActionText,
                { color: item.active ? COLORS.signal : COLORS.ok },
              ]}
            >
              {item.active ? 'Désactiver' : 'Réactiver'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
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
          <Text style={styles.headerTitle}>Zones de secours</Text>
          <Text style={styles.headerSubtitle}>
            {filteredZones.length} zone{filteredZones.length > 1 ? 's' : ''}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.headerIconBtn}
          onPress={() => fetchZones()}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Actualiser"
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={COLORS.signal} />
          ) : (
            <Ionicons name="reload" size={19} color={COLORS.signal} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerIconBtn}
          onPress={openCreateForm}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Créer une zone"
        >
          <Ionicons name="add" size={24} color={COLORS.signal} />
        </TouchableOpacity>
      </View>

      <View style={styles.sheet}>
        {/* Recherche */}
        <View style={styles.searchWrap}>
          <View style={[styles.searchBar, searchFocused && styles.searchBarFocused]}>
            <Ionicons name="search" size={20} color={COLORS.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Nom ou description de la zone"
              placeholderTextColor={COLORS.placeholder}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              autoCorrect={false}
              returnKeyType="search"
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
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
            const riskMeta =
              f.key === 'LOW' ||
              f.key === 'MEDIUM' ||
              f.key === 'HIGH' ||
              f.key === 'CRITICAL'
                ? RISK_LEVEL_META[f.key]
                : null;
            return (
              <TouchableOpacity
                key={f.key}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setActiveFilter(f.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                {riskMeta ? (
                  <View
                    style={[styles.filterDot, { backgroundColor: riskMeta.color }]}
                  />
                ) : null}
                <Text
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}
                >
                  {f.key === 'ALL' ? `${f.label} (${zones.length})` : f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Liste */}
        {isLoading && zones.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={COLORS.signal} />
            <Text style={styles.loadingText}>Chargement des zones…</Text>
          </View>
        ) : (
          <FlatList
            data={filteredZones}
            keyExtractor={(item) => item.id}
            renderItem={renderZoneItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            refreshControl={
              <RefreshControl
                refreshing={isLoading}
                onRefresh={() => {
                  void fetchZones();
                }}
                tintColor={COLORS.signal}
                colors={[COLORS.signal]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="map-outline" size={38} color={COLORS.placeholder} />
                <Text style={styles.emptyTitle}>Aucune zone de secours</Text>
                <Text style={styles.emptySubtitle}>
                  {searchQuery || activeFilter !== 'ALL'
                    ? 'Aucune zone ne correspond à vos critères.'
                    : 'Créez une première zone en traçant son polygone sur la carte.'}
                </Text>
                {!searchQuery && activeFilter === 'ALL' ? (
                  <TouchableOpacity
                    style={styles.emptyCreateBtn}
                    onPress={openCreateForm}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="add" size={18} color="#FFFFFF" />
                    <Text style={styles.emptyCreateBtnText}>Créer une zone</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            }
          />
        )}
      </View>

      {/* Modale Création / Modification de RescueZone */}
      <Modal
        visible={isFormVisible}
        transparent
        animationType="slide"
        onRequestClose={closeForm}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeForm}
            disabled={isSaving}
            accessibilityLabel="Fermer"
          />

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={[styles.modalCard, { maxHeight: windowHeight * 0.92 }]}>
              <View style={styles.modalHeader}>
                <View style={styles.modalHeaderText}>
                  <Text style={styles.modalTitle}>
                    {formMode === 'CREATE'
                      ? 'Nouvelle zone de secours'
                      : 'Modifier la zone'}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    Polygone géographique WGS84 (SRID 4326)
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={closeForm}
                  style={styles.modalCloseBtn}
                  disabled={isSaving}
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
                keyboardShouldPersistTaps="handled"
              >
                {formError ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle" size={18} color={COLORS.signal} />
                    <Text style={styles.errorText}>{formError}</Text>
                  </View>
                ) : null}

                {/* Nom */}
                <Text style={styles.fieldLabel}>Nom de la zone *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex : Zone Industrielle Nord"
                  placeholderTextColor={COLORS.placeholder}
                  value={name}
                  onChangeText={setName}
                  maxLength={100}
                />

                {/* Niveau de risque */}
                <Text style={styles.fieldLabel}>Niveau de risque géographique *</Text>
                <View style={styles.riskGrid}>
                  {RISK_LEVEL_LIST.map((lvl) => {
                    const meta = RISK_LEVEL_META[lvl];
                    const selected = riskLevel === lvl;
                    return (
                      <TouchableOpacity
                        key={lvl}
                        style={[
                          styles.riskOption,
                          selected && {
                            borderColor: meta.color,
                            backgroundColor: meta.softBg,
                          },
                        ]}
                        onPress={() => setRiskLevel(lvl)}
                        activeOpacity={0.75}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                      >
                        <View
                          style={[
                            styles.riskDotLarge,
                            { backgroundColor: meta.color },
                          ]}
                        />
                        <Text
                          style={[
                            styles.riskOptionText,
                            selected && { color: meta.color, fontWeight: '700' },
                          ]}
                        >
                          {meta.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Description */}
                <Text style={styles.fieldLabel}>Description</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Précisez les caractéristiques ou consignes de la zone…"
                  placeholderTextColor={COLORS.placeholder}
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  maxLength={2000}
                />

                {/* Polygone */}
                <Text style={styles.fieldLabel}>Délimitation (Polygone) *</Text>
                <TouchableOpacity
                  style={[
                    styles.polygonBox,
                    vertexCount >= 3 && styles.polygonBoxReady,
                  ]}
                  onPress={handleOpenMapPicker}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                >
                  <View style={styles.polygonIconWrap}>
                    <Ionicons
                      name={vertexCount >= 3 ? 'checkmark-circle' : 'locate-outline'}
                      size={24}
                      color={vertexCount >= 3 ? COLORS.ok : COLORS.signal}
                    />
                  </View>
                  <View style={styles.polygonTextWrap}>
                    <Text style={styles.polygonTitle}>
                      {vertexCount >= 3
                        ? `Polygone défini (${vertexCount} sommets)`
                        : 'Délimiter le polygone sur la carte'}
                    </Text>
                    <Text style={styles.polygonSub}>
                      {vertexCount >= 3
                        ? 'Touchez pour ajuster les marqueurs sur la carte'
                        : 'Ouvre la carte pour placer les marqueurs de la zone'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
                </TouchableOpacity>
              </ScrollView>

              <View
                style={[styles.modalFooter, { paddingBottom: insets.bottom + 16 }]}
              >
                <TouchableOpacity
                  style={[styles.saveBtn, isSaving && styles.btnDisabled]}
                  onPress={handleSaveZone}
                  disabled={isSaving}
                  activeOpacity={0.85}
                >
                  {isSaving ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.saveBtnText}>
                      {formMode === 'CREATE'
                        ? 'Créer la zone'
                        : 'Enregistrer les modifications'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -6,
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.7,
  },
  headerSubtitle: {
    marginTop: 2,
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  searchWrap: {
    paddingHorizontal: 24,
    paddingTop: 20,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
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
    fontSize: 15,
    color: COLORS.ink,
  },
  filtersScroll: {
    flexGrow: 0,
  },
  filtersContent: {
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 12,
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.field,
  },
  filterChipActive: {
    backgroundColor: COLORS.ink,
  },
  filterDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: COLORS.muted,
  },
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    flexGrow: 1,
  },
  separator: {
    height: 1,
    backgroundColor: COLORS.line,
  },
  zoneCard: {
    paddingVertical: 16,
  },
  zoneHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  zoneTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  riskText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusPillActive: {
    backgroundColor: '#ECFDF5',
  },
  statusPillInactive: {
    backgroundColor: '#F3F4F6',
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusPillTextActive: {
    color: COLORS.ok,
  },
  statusPillTextInactive: {
    color: COLORS.muted,
  },
  vertexMeta: {
    fontSize: 12,
    color: COLORS.muted,
  },
  zoneName: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
  },
  zoneDesc: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
  },
  zoneDescMuted: {
    marginTop: 4,
    fontSize: 13,
    fontStyle: 'italic',
    color: COLORS.placeholder,
  },
  zoneActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  zoneActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.field,
  },
  zoneActionDanger: {
    backgroundColor: '#FEF2F2',
  },
  zoneActionOk: {
    backgroundColor: '#ECFDF5',
  },
  zoneActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
  },
  emptySubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
    textAlign: 'center',
  },
  emptyCreateBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.signal,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  emptyCreateBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(22, 24, 29, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  modalHeaderText: {
    flex: 1,
    paddingRight: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.ink,
  },
  modalSubtitle: {
    marginTop: 2,
    fontSize: 13,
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
  },
  modalScrollContent: {
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 20,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.signal,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    backgroundColor: COLORS.field,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.ink,
  },
  textArea: {
    minHeight: 86,
  },
  riskGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  riskOption: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    backgroundColor: '#FFFFFF',
  },
  riskDotLarge: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  riskOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  polygonBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: COLORS.field,
    borderWidth: 1.5,
    borderColor: COLORS.line,
  },
  polygonBoxReady: {
    borderColor: COLORS.ok,
    backgroundColor: '#ECFDF5',
  },
  polygonIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  polygonTextWrap: {
    flex: 1,
  },
  polygonTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  polygonSub: {
    marginTop: 2,
    fontSize: 12,
    color: COLORS.muted,
  },
  modalFooter: {
    paddingHorizontal: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  saveBtn: {
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
