import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import ToastService from '@/src/core/components/ToastService';
import type {
  DirectionsResult,
  LatLonCoordinate,
} from '@/src/features/map/models/DirectionsModels';
import MapboxDirectionsService from '@/src/features/map/services/MapboxDirectionsService';

const RNCWebView = WebView as any;

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  chip: '#F3F4F6',
  line: '#E6E8EC',
  routeBlue: '#2563EB',
  startGreen: '#1F9D6B',
};

function buildRoutePickerHtml(
  token: string,
  startPos: LatLonCoordinate,
  initialWaypoints: LatLonCoordinate[]
): string {
  const initialWaypointsJson = JSON.stringify(initialWaypoints);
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
    .wp-pin {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 2.5px solid #FFFFFF;
      color: #FFFFFF;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 8px rgba(22, 24, 29, 0.35);
    }
    .wp-start { background: ${COLORS.startGreen}; width: 32px; height: 32px; }
    .wp-mid { background: ${COLORS.routeBlue}; cursor: grab; }
    .wp-end { background: ${COLORS.signal}; width: 32px; height: 32px; cursor: grab; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    mapboxgl.accessToken = '${token}';
    var startPos = { latitude: ${startPos.latitude}, longitude: ${startPos.longitude} };
    var waypoints = ${initialWaypointsJson};
    var mapLoaded = false;
    var startMarker = null;
    var waypointMarkers = [];

    var map = new mapboxgl.Map({
      container: 'map',
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [startPos.longitude, startPos.latitude],
      zoom: 13
    });

    map.addControl(
      new mapboxgl.NavigationControl({ showZoom: false, showCompass: true, visualizePitch: false }),
      'top-right'
    );

    function postWaypoints() {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'WAYPOINTS_CHANGED',
          waypoints: waypoints
        }));
      }
    }

    function renderAll() {
      if (startMarker) {
        startMarker.remove();
        startMarker = null;
      }
      waypointMarkers.forEach(function (m) { m.remove(); });
      waypointMarkers = [];

      var startEl = document.createElement('div');
      startEl.className = 'wp-pin wp-start';
      startEl.textContent = 'D';
      startMarker = new mapboxgl.Marker({ element: startEl })
        .setLngLat([startPos.longitude, startPos.latitude])
        .addTo(map);

      waypoints.forEach(function (wp, idx) {
        var isLast = idx === waypoints.length - 1;
        var el = document.createElement('div');
        el.className = 'wp-pin ' + (isLast ? 'wp-end' : 'wp-mid');
        el.textContent = isLast ? 'A' : String(idx + 1);
        var marker = new mapboxgl.Marker({ element: el, draggable: true })
          .setLngLat([wp.longitude, wp.latitude])
          .addTo(map);
        marker.on('dragend', function () {
          var pos = marker.getLngLat();
          waypoints[idx] = { latitude: pos.lat, longitude: pos.lng };
          updatePreviewLine();
          postWaypoints();
        });
        waypointMarkers.push(marker);
      });

      updatePreviewLine();
    }

    function updatePreviewLine() {
      if (!mapLoaded || !map.getSource('draft-line-source')) return;
      var coords = [[startPos.longitude, startPos.latitude]].concat(
        waypoints.map(function (wp) { return [wp.longitude, wp.latitude]; })
      );
      var features = coords.length >= 2
        ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }]
        : [];
      map.getSource('draft-line-source').setData({
        type: 'FeatureCollection',
        features: features
      });
    }

    map.on('load', function () {
      mapLoaded = true;
      map.addSource('draft-line-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });
      map.addLayer({
        id: 'draft-line-layer',
        type: 'line',
        source: 'draft-line-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '${COLORS.routeBlue}',
          'line-width': 3.5,
          'line-dasharray': [2, 1.5],
          'line-opacity': 0.85
        }
      });
      renderAll();
    });

    map.on('click', function (e) {
      if (waypoints.length >= 24) return;
      waypoints.push({ latitude: e.lngLat.lat, longitude: e.lngLat.lng });
      renderAll();
      postWaypoints();
    });

    window.syncState = function (nextStart, nextWaypoints) {
      startPos = nextStart;
      waypoints = Array.isArray(nextWaypoints) ? nextWaypoints.slice() : [];
      renderAll();
    };
  </script>
</body>
</html>
  `;
}

export interface DemoRoutePickerModalProps {
  visible: boolean;
  startPosition: LatLonCoordinate;
  initialDemoPosition: LatLonCoordinate;
  initialWaypoints?: LatLonCoordinate[];
  onCancel: () => void;
  onConfirm: (result: {
    startPosition: LatLonCoordinate;
    waypoints: LatLonCoordinate[];
    directions: DirectionsResult;
  }) => void;
}

function DemoRoutePickerBody({
  startPosition,
  initialDemoPosition,
  initialWaypoints = [],
  onCancel,
  onConfirm,
}: Omit<DemoRoutePickerModalProps, 'visible'>) {
  const webViewRef = useRef<any>(null);
  const [effectiveStart, setEffectiveStart] = useState<LatLonCoordinate>(startPosition);
  const [waypoints, setWaypoints] = useState<LatLonCoordinate[]>(initialWaypoints);
  const [isCalculating, setIsCalculating] = useState(false);

  const mapboxToken = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim() ?? '';
  const hasMapboxToken = mapboxToken.startsWith('pk.');

  const html = useMemo(
    () =>
      hasMapboxToken
        ? buildRoutePickerHtml(mapboxToken, startPosition, initialWaypoints)
        : '',
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasMapboxToken, mapboxToken]
  );

  const syncWebViewState = (
    nextStart: LatLonCoordinate,
    nextWaypoints: LatLonCoordinate[]
  ) => {
    webViewRef.current?.injectJavaScript(`
      if (window.syncState) {
        window.syncState(${JSON.stringify(nextStart)}, ${JSON.stringify(nextWaypoints)});
      }
      true;
    `);
  };

  const handleRemovePoint = (index: number) => {
    const next = waypoints.filter((_, idx) => idx !== index);
    setWaypoints(next);
    syncWebViewState(effectiveStart, next);
  };

  const handleResetSelection = () => {
    setWaypoints([]);
    syncWebViewState(effectiveStart, []);
  };

  const handleUseInitialDemoStart = () => {
    setEffectiveStart(initialDemoPosition);
    syncWebViewState(initialDemoPosition, waypoints);
  };

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'WAYPOINTS_CHANGED' && Array.isArray(data.waypoints)) {
        setWaypoints(data.waypoints);
      }
    } catch {
      // ignore non-JSON messages
    }
  };

  const handleConfirm = async () => {
    if (waypoints.length === 0) {
      ToastService.error('Ajoutez au moins une destination sur la carte.');
      return;
    }

    setIsCalculating(true);
    try {
      const orderedPoints = [effectiveStart, ...waypoints];
      const directions = await MapboxDirectionsService.getRouteWithWaypoints(orderedPoints);
      onConfirm({
        startPosition: effectiveStart,
        waypoints,
        directions,
      });
    } catch (err: any) {
      ToastService.error(
        err?.message || "Impossible de calculer l'itinéraire routier Mapbox."
      );
    } finally {
      setIsCalculating(false);
    }
  };

  const differsFromInitial =
    Math.abs(effectiveStart.latitude - initialDemoPosition.latitude) > 0.00001 ||
    Math.abs(effectiveStart.longitude - initialDemoPosition.longitude) > 0.00001;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>Configurer l&apos;itinéraire</Text>
            <Text style={styles.subtitle}>
              D = Départ · Touchez la carte pour ajouter étapes (1, 2…) et arrivée (A).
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
              <Text style={styles.loadingText}>
                EXPO_PUBLIC_MAPBOX_TOKEN manquant dans mobile/.env.
              </Text>
            </View>
          )}
        </View>

        <View style={styles.footer}>
          {differsFromInitial ? (
            <TouchableOpacity
              style={styles.resetStartBanner}
              onPress={handleUseInitialDemoStart}
              activeOpacity={0.75}
            >
              <Ionicons name="refresh" size={14} color={COLORS.routeBlue} />
              <Text style={styles.resetStartText}>
                Utiliser la position initiale DEMO comme départ
              </Text>
            </TouchableOpacity>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pointsRow}
          >
            <View style={[styles.pointChip, styles.pointChipStart]}>
              <Text style={styles.pointChipStartText}>Départ</Text>
            </View>

            {waypoints.length === 0 ? (
              <Text style={styles.emptyHint}>Touchez la carte pour ajouter un point…</Text>
            ) : (
              waypoints.map((_, idx) => {
                const isLast = idx === waypoints.length - 1;
                return (
                  <TouchableOpacity
                    key={`${idx}-${waypoints.length}`}
                    style={[styles.pointChip, isLast && styles.pointChipEnd]}
                    onPress={() => handleRemovePoint(idx)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.pointChipText,
                        isLast && styles.pointChipEndText,
                      ]}
                    >
                      {isLast ? 'Arrivée' : `Étape ${idx + 1}`}
                    </Text>
                    <Ionicons
                      name="close-circle"
                      size={16}
                      color={isLast ? '#FFFFFF' : COLORS.muted}
                    />
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onCancel}
              disabled={isCalculating}
              activeOpacity={0.75}
            >
              <Text style={styles.cancelText}>Annuler</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.resetBtn,
                (waypoints.length === 0 || isCalculating) && styles.btnDisabled,
              ]}
              onPress={handleResetSelection}
              disabled={waypoints.length === 0 || isCalculating}
              activeOpacity={0.75}
            >
              <Ionicons name="trash-outline" size={18} color={COLORS.signal} />
              <Text style={styles.resetBtnText}>Recommencer</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.confirmBtn,
                (waypoints.length === 0 || isCalculating) && styles.btnDisabled,
              ]}
              onPress={handleConfirm}
              disabled={waypoints.length === 0 || isCalculating}
              activeOpacity={0.85}
            >
              {isCalculating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                  <Text style={styles.confirmText}>Confirmer</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
  );
}

export default function DemoRoutePickerModal({
  visible,
  startPosition,
  initialDemoPosition,
  initialWaypoints,
  onCancel,
  onConfirm,
}: DemoRoutePickerModalProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      {visible ? (
        <DemoRoutePickerBody
          startPosition={startPosition}
          initialDemoPosition={initialDemoPosition}
          initialWaypoints={initialWaypoints}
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
    fontSize: 12,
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
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  loadingText: {
    marginTop: 8,
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    backgroundColor: '#FFFFFF',
    gap: 10,
  },
  resetStartBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
  },
  resetStartText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.routeBlue,
  },
  pointsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  pointChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.chip,
  },
  pointChipStart: {
    backgroundColor: '#ECFDF5',
  },
  pointChipStartText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.startGreen,
  },
  pointChipEnd: {
    backgroundColor: COLORS.signal,
  },
  pointChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  pointChipEndText: {
    color: '#FFFFFF',
  },
  emptyHint: {
    fontSize: 12,
    color: COLORS.muted,
    fontStyle: 'italic',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 12,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#FDECEE',
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.signal,
  },
  confirmBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: COLORS.signal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.45,
  },
});
