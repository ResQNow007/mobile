import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import LocationApis from '@/src/features/geolocation/apis/LocationApis';
import useLocation from '@/src/features/geolocation/hooks/useLocation';
import { NearbyResponderResponse } from '@/src/features/geolocation/models/LocationModels';

const RADIUS_OPTIONS = [1, 3, 5, 10] as const;

interface NearbyRespondersModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function NearbyRespondersModal({ visible, onClose }: NearbyRespondersModalProps) {
  const { deviceCoords, fetchCurrentPosition } = useLocation();
  const deviceCoordsRef = React.useRef(deviceCoords);
  useEffect(() => {
    deviceCoordsRef.current = deviceCoords;
  }, [deviceCoords]);
  const [responders, setResponders] = useState<NearbyResponderResponse[]>([]);
  const [radiusKm, setRadiusKm] = useState<number>(10);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchResponders = useCallback(
    async (radius: number) => {
      setIsLoading(true);
      setError(null);
      try {
        const coords = deviceCoordsRef.current ?? (await fetchCurrentPosition());
        if (!coords) {
          setError('Position GPS indisponible.');
          return;
        }
        const res = await LocationApis.getNearbyResponders(
          coords.latitude,
          coords.longitude,
          { radiusKm: radius, progressive: false }
        );
        setResponders(res.responders || []);
      } catch (err: any) {
        const msg =
          err?.response?.data?.message ||
          (err?.response?.status === 403
            ? 'Accès non autorisé pour ce profil utilisateur.'
            : err?.message || 'Impossible de charger les secouristes proches.');
        setError(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [fetchCurrentPosition]
  );

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        fetchResponders(radiusKm);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visible, radiusKm, fetchResponders]);

  const formatDistance = (meters: number) => {
    if (meters < 1000) {
      return `${Math.round(meters)} m`;
    }
    return `${(meters / 1000).toFixed(1)} km`;
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Secouristes disponibles</Text>
              <Text style={styles.subtitle}>
                Rayon de recherche : {radiusKm} km
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Radius selector */}
          <View style={styles.radiusBar}>
            {RADIUS_OPTIONS.map((r) => (
              <TouchableOpacity
                key={r}
                style={[styles.radiusChip, radiusKm === r && styles.radiusChipActive]}
                onPress={() => setRadiusKm(r)}
              >
                <Text style={[styles.radiusText, radiusKm === r && styles.radiusTextActive]}>
                  {r} km
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Content */}
          {isLoading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="large" color="#059669" />
              <Text style={styles.loadingText}>Recherche des secouristes...</Text>
            </View>
          ) : error ? (
            <View style={styles.centerContainer}>
              <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={() => fetchResponders(radiusKm)}
              >
                <Text style={styles.retryBtnText}>Réessayer</Text>
              </TouchableOpacity>
            </View>
          ) : responders.length === 0 ? (
            <View style={styles.centerContainer}>
              <Ionicons name="shield-outline" size={48} color="#94A3B8" />
              <Text style={styles.emptyTitle}>Aucun secouriste trouvé</Text>
              <Text style={styles.emptySubtitle}>
                Aucun secouriste disponible dans un rayon de {radiusKm} km pour le moment.
              </Text>
            </View>
          ) : (
            <FlatList
              data={responders}
              keyExtractor={(item) => item.responderId}
              renderItem={({ item, index }) => (
                <View style={styles.responderCard}>
                  <View style={styles.responderIconWrap}>
                    <Ionicons name="shield-checkmark" size={22} color="#059669" />
                  </View>
                  <View style={styles.responderInfo}>
                    <Text style={styles.responderName}>Secouriste #{index + 1}</Text>
                    <Text style={styles.responderId} numberOfLines={1}>
                      ID: {item.responderId}
                    </Text>
                  </View>
                  <View style={styles.distanceBadge}>
                    <Ionicons name="navigate" size={13} color="#2563EB" />
                    <Text style={styles.distanceText}>
                      {formatDistance(item.distanceMeters)}
                    </Text>
                  </View>
                </View>
              )}
              contentContainerStyle={styles.listContent}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '80%',
    minHeight: 380,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  radiusBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  radiusChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  radiusChipActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  radiusText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  radiusTextActive: {
    color: '#FFFFFF',
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: '#64748B',
  },
  errorText: {
    marginTop: 10,
    fontSize: 13,
    color: '#DC2626',
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#059669',
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  emptyTitle: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptySubtitle: {
    marginTop: 4,
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  listContent: {
    paddingBottom: 20,
    gap: 10,
  },
  responderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  responderIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  responderInfo: {
    flex: 1,
  },
  responderName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  responderId: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
    maxWidth: 150,
  },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  distanceText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
});
