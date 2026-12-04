import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import ToastService from '@/src/core/components/ToastService';
import LocationService from '@/src/features/geolocation/services/LocationService';
import type { LatLonCoordinate } from '@/src/features/map/models/DirectionsModels';

const RNCWebView = WebView as any;

const DEFAULT_CENTER: LatLonCoordinate = {
  latitude: 48.8566,
  longitude: 2.3522,
};

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  chip: '#F3F4F6',
  line: '#E6E8EC',
};

function buildPositionPickerHtml(
  token: string,
  center: LatLonCoordinate,
  hasInitialMarker: boolean
): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link href="https://api.mapbox.com/mapbox-gl-js/v3.4.0/mapbox-gl.css" rel="stylesheet" />
  <script src="https://api.mapbox.com/mapbox-gl-js/v3.4.0/mapbox-gl.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body, #map { width: 100%; height: 100%; }
    .demo-pin {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: ${COLORS.signal};
      border: 3px solid #FFFFFF;
      box-shadow: 0 3px 10px rgba(22, 24, 29, 0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #FFFFFF;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      font-weight: 800;
      cursor: grab;
    }
    .real-user-dot {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #2563EB;
      border: 2.5px solid #FFFFFF;
      box-shadow: 0 0 0 6px rgba(37, 99, 235, 0.2);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    mapboxgl.accessToken = '${token}';
    var map = new mapboxgl.Map({
      container: 'map',
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [${center.longitude}, ${center.latitude}],
      zoom: 13
    });

    map.addControl(
      new mapboxgl.NavigationControl({ showZoom: false, showCompass: true, visualizePitch: false }),
      'top-right'
    );

    var marker = null;
    var realUserMarker = null;

    function notifyPosition(lng, lat) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'POSITION_SELECTED',
          latitude: lat,
          longitude: lng
        }));
      }
    }

    function placeMarker(lng, lat) {
      if (!marker) {
        var el = document.createElement('div');
        el.className = 'demo-pin';
        el.textContent = 'D';
        marker = new mapboxgl.Marker({ element: el, draggable: true })
          .setLngLat([lng, lat])
          .addTo(map);
        marker.on('dragend', function () {
          var pos = marker.getLngLat();
          notifyPosition(pos.lng, pos.lat);
        });
      } else {
        marker.setLngLat([lng, lat]);
      }
      notifyPosition(lng, lat);
    }

    map.on('load', function () {
      if (${hasInitialMarker ? 'true' : 'false'}) {
        placeMarker(${center.longitude}, ${center.latitude});
      }
    });

    map.on('click', function (e) {
      placeMarker(e.lngLat.lng, e.lngLat.lat);
    });

    window.setMarkerPosition = function (lng, lat) {
      placeMarker(lng, lat);
      map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 13) });
    };

    window.centerOnRealPosition = function (lng, lat, alsoPlaceMarker) {
      if (!realUserMarker) {
        var el = document.createElement('div');
        el.className = 'real-user-dot';
        realUserMarker = new mapboxgl.Marker(el).setLngLat([lng, lat]).addTo(map);
      } else {
        realUserMarker.setLngLat([lng, lat]);
      }
      map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 15) });
      if (alsoPlaceMarker) {
        placeMarker(lng, lat);
      }
    };
  </script>
</body>
</html>
  `;
}

export interface DemoPositionPickerModalProps {
  visible: boolean;
  initialPosition?: LatLonCoordinate | null;
  onCancel: () => void;
  onConfirm: (position: LatLonCoordinate) => void;
}

function DemoPositionPickerBody({
  initialPosition,
  onCancel,
  onConfirm,
}: Omit<DemoPositionPickerModalProps, 'visible'>) {
  const webViewRef = useRef<any>(null);
  const [selectedPosition, setSelectedPosition] = useState<LatLonCoordinate | null>(
    initialPosition ?? null
  );
  const [isMapReady, setIsMapReady] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  const mapboxToken = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim() ?? '';
  const hasMapboxToken = mapboxToken.startsWith('pk.');
  const startCenter = initialPosition ?? DEFAULT_CENTER;

  // If GPS permission is already granted and no initial DEMO position is set yet,
  // center the map near the user's real position without requesting permission.
  useEffect(() => {
    if (!isMapReady || initialPosition) return;
    let cancelled = false;
    (async () => {
      try {
        const granted = await LocationService.hasPermission();
        if (!granted || cancelled) return;
        const coords = await LocationService.getCurrentPosition();
        if (cancelled) return;
        webViewRef.current?.injectJavaScript(`
          if (window.centerOnRealPosition) {
            window.centerOnRealPosition(${coords.longitude}, ${coords.latitude}, false);
          }
          true;
        `);
      } catch {
        // Silent fallback to default map center
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isMapReady, initialPosition]);

  const handleCenterOnRealPosition = async () => {
    if (isLocating) return;
    setIsLocating(true);
    try {
      const coords = await LocationService.getCurrentPosition();
      webViewRef.current?.injectJavaScript(`
        if (window.centerOnRealPosition) {
          window.centerOnRealPosition(${coords.longitude}, ${coords.latitude}, true);
        }
        true;
      `);
    } catch (err: any) {
      if (err?.message === 'LOCATION_PERMISSION_DENIED') {
        ToastService.error(
          'Permission GPS refusée. Touchez directement la carte pour choisir une position.'
        );
      } else {
        ToastService.error('Impossible de récupérer votre position actuelle.');
      }
    } finally {
      setIsLocating(false);
    }
  };

  const html = useMemo(
    () =>
      hasMapboxToken
        ? buildPositionPickerHtml(mapboxToken, startCenter, Boolean(initialPosition))
        : '',
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasMapboxToken, mapboxToken]
  );

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (
        data.type === 'POSITION_SELECTED' &&
        typeof data.latitude === 'number' &&
        typeof data.longitude === 'number'
      ) {
        setSelectedPosition({
          latitude: data.latitude,
          longitude: data.longitude,
        });
      }
    } catch {
      // ignore non-JSON WebView messages
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>Position initiale DEMO</Text>
            <Text style={styles.subtitle}>
              Touchez la carte pour placer ou déplacer votre marqueur de départ.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
          >
            <Ionicons name="close" size={22} color={COLORS.ink} />
          </TouchableOpacity>
        </View>

        <View style={styles.mapContainer}>
          {hasMapboxToken ? (
            <RNCWebView
              ref={webViewRef}
              originWhitelist={['*']}
              source={{ html }}
              onMessage={handleMessage}
              onLoadEnd={() => setIsMapReady(true)}
              style={styles.webView}
              javaScriptEnabled
              domStorageEnabled
              startInLoadingState
              renderLoading={() => (
                <View style={styles.loadingOverlay}>
                  <ActivityIndicator size="large" color={COLORS.signal} />
                  <Text style={styles.loadingText}>Chargement de la carte…</Text>
                </View>
              )}
            />
          ) : (
            <View style={styles.loadingOverlay}>
              <Text style={styles.errorTitle}>Carte Mapbox indisponible</Text>
              <Text style={styles.loadingText}>
                Configurez EXPO_PUBLIC_MAPBOX_TOKEN dans mobile/.env.
              </Text>
            </View>
          )}

          {hasMapboxToken ? (
            <TouchableOpacity
              style={styles.recenterBtn}
              onPress={handleCenterOnRealPosition}
              disabled={isLocating}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Recentrer sur ma vraie position"
            >
              {isLocating ? (
                <ActivityIndicator size="small" color={COLORS.signal} />
              ) : (
                <Ionicons name="locate" size={22} color={COLORS.ink} />
              )}
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.footer}>
          <View style={styles.coordsBanner}>
            <Ionicons
              name={selectedPosition ? 'location' : 'location-outline'}
              size={18}
              color={selectedPosition ? COLORS.signal : COLORS.muted}
            />
            <Text style={styles.coordsText}>
              {selectedPosition
                ? `${selectedPosition.latitude.toFixed(5)}, ${selectedPosition.longitude.toFixed(5)}`
                : 'Aucune position sélectionnée sur la carte'}
            </Text>
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onCancel}
              activeOpacity={0.75}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>Annuler</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.confirmBtn,
                !selectedPosition && styles.confirmBtnDisabled,
              ]}
              onPress={() => {
                if (selectedPosition) {
                  onConfirm(selectedPosition);
                }
              }}
              disabled={!selectedPosition}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <Ionicons name="checkmark" size={18} color="#FFFFFF" />
              <Text style={styles.confirmText}>Confirmer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
  );
}

export default function DemoPositionPickerModal({
  visible,
  initialPosition,
  onCancel,
  onConfirm,
}: DemoPositionPickerModalProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      {visible ? (
        <DemoPositionPickerBody
          initialPosition={initialPosition}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
    gap: 12,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 13,
    color: COLORS.muted,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  webView: {
    flex: 1,
    backgroundColor: COLORS.chip,
  },
  recenterBtn: {
    position: 'absolute',
    right: 16,
    bottom: 18,
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#16181D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 6,
  },
  loadingText: {
    marginTop: 8,
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    backgroundColor: '#FFFFFF',
    gap: 12,
  },
  coordsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.chip,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  coordsText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  confirmBtn: {
    flex: 1.3,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.signal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmBtnDisabled: {
    opacity: 0.45,
  },
  confirmText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
