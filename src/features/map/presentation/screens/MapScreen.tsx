import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';

const RNCWebView = WebView as any;
import useLocation from '@/src/features/geolocation/hooks/useLocation';
import LocationApis from '@/src/features/geolocation/apis/LocationApis';
import IncidentApis from '@/src/features/incidents/apis/IncidentApis';
import { NearbyResponderResponse } from '@/src/features/geolocation/models/LocationModels';
import { IncidentResponse } from '@/src/features/incidents/models/IncidentModels';
import IncidentDetailModal from '@/src/features/incidents/presentation/components/IncidentDetailModal';
import { useAppSelector } from '@/src/core/redux/hooks';

type FilterType = 'ALL' | 'RESPONDERS' | 'SEARCHING' | 'IN_PROGRESS';

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  line: '#E6E8EC',
  chip: '#F3F4F6',
  // Mêmes couleurs de statut que la liste des incidents
  responder: '#1F9D6B',
  searching: '#C77700',
  inProgress: '#2563EB',
};

/**
 * HTML de la carte. Il est construit UNE seule fois : les données (secouristes,
 * incidents, filtre, position) sont ensuite poussées via injectJavaScript.
 * Ainsi la carte ne se recharge pas à chaque rafraîchissement.
 */
function buildMapHtml(token: string, lat: number, lon: number) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Carte</title>
  <link href="https://api.mapbox.com/mapbox-gl-js/v3.4.0/mapbox-gl.css" rel="stylesheet" />
  <script src="https://api.mapbox.com/mapbox-gl-js/v3.4.0/mapbox-gl.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body, #map { width: 100%; height: 100%; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }

    /* Repères */
    .pin {
      position: relative;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #FFFFFF;
      border: 3px solid #FFFFFF;
      box-shadow: 0 2px 8px rgba(22, 24, 29, 0.25);
      cursor: pointer;
    }
    .pin--responder { background: ${COLORS.responder}; }
    .pin--searching { background: ${COLORS.searching}; }
    .pin--progress  { background: ${COLORS.inProgress}; }

    /* Seules les alertes en attente pulsent : le mouvement signale l'urgence */
    .pin--searching::after {
      content: '';
      position: absolute;
      inset: -3px;
      border-radius: 50%;
      border: 2px solid ${COLORS.searching};
      animation: pulse 1.8s ease-out infinite;
    }
    @keyframes pulse {
      0%   { transform: scale(1);   opacity: 0.8; }
      100% { transform: scale(1.8); opacity: 0; }
    }

    /* Position de l'utilisateur */
    .user-dot {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: ${COLORS.ink};
      border: 3px solid #FFFFFF;
      box-shadow: 0 0 0 6px rgba(22, 24, 29, 0.12);
    }

    /* Bulle d'information */
    .mapboxgl-popup-content {
      min-width: 190px;
      max-width: 260px;
      padding: 14px 16px;
      border-radius: 16px;
      box-shadow: 0 8px 24px rgba(22, 24, 29, 0.18);
    }
    .popup-status {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 6px;
      font-size: 13px;
      font-weight: 700;
    }
    .popup-dot { width: 8px; height: 8px; border-radius: 50%; }
    .popup-title { font-size: 16px; font-weight: 700; color: ${COLORS.ink}; }
    .popup-desc { margin-top: 4px; font-size: 14px; line-height: 20px; color: ${COLORS.muted}; }
    .popup-btn {
      display: block;
      width: 100%;
      height: 44px;
      margin-top: 12px;
      border: 0;
      border-radius: 12px;
      background: ${COLORS.ink};
      color: #FFFFFF;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div id="map"></div>

  <script>
    var COLORS = {
      responder: '${COLORS.responder}',
      searching: '${COLORS.searching}',
      progress: '${COLORS.inProgress}'
    };

    var ICON_SHIELD = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>';
    var ICON_ALERT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
    var ICON_NAV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';

    mapboxgl.accessToken = '${token}';

    var map = new mapboxgl.Map({
      container: 'map',
      style: 'mapbox://styles/mapbox/light-v11',
      center: [${lon}, ${lat}],
      zoom: 13,
      attributionControl: false
    });
    window.map = map;

    map.addControl(
      new mapboxgl.NavigationControl({ showZoom: false, showCompass: true, visualizePitch: false }),
      'top-right'
    );

    // Position de l'utilisateur
    var userEl = document.createElement('div');
    userEl.className = 'user-dot';
    var userMarker = new mapboxgl.Marker(userEl).setLngLat([${lon}, ${lat}]).addTo(map);

    var allResponders = [];
    var allIncidents = [];
    var currentFilter = 'ALL';
    var responderMarkers = [];
    var incidentMarkers = [];

    function sendIncidentClick(id) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'INCIDENT_CLICK',
          incidentId: id
        }));
      }
    }

    function pinElement(className, iconSvg) {
      var el = document.createElement('div');
      el.className = 'pin ' + className;
      el.innerHTML = iconSvg; // icônes statiques uniquement
      return el;
    }

    // Contenu de la bulle construit en DOM + textContent :
    // les descriptions saisies par les utilisateurs ne peuvent pas injecter de HTML.
    function popupContent(color, statusLabel, title, desc, incidentId) {
      var root = document.createElement('div');

      var status = document.createElement('div');
      status.className = 'popup-status';
      var dot = document.createElement('span');
      dot.className = 'popup-dot';
      dot.style.background = color;
      var label = document.createElement('span');
      label.style.color = color;
      label.textContent = statusLabel;
      status.appendChild(dot);
      status.appendChild(label);
      root.appendChild(status);

      var titleEl = document.createElement('div');
      titleEl.className = 'popup-title';
      titleEl.textContent = title;
      root.appendChild(titleEl);

      if (desc) {
        var descEl = document.createElement('div');
        descEl.className = 'popup-desc';
        descEl.textContent = desc;
        root.appendChild(descEl);
      }

      if (incidentId) {
        var btn = document.createElement('button');
        btn.className = 'popup-btn';
        btn.textContent = 'Voir les détails';
        btn.addEventListener('click', function () { sendIncidentClick(incidentId); });
        root.appendChild(btn);
      }
      return root;
    }

    function renderMarkers() {
      responderMarkers.forEach(function (m) { m.remove(); });
      responderMarkers = [];
      incidentMarkers.forEach(function (m) { m.remove(); });
      incidentMarkers = [];

      // Secouristes
      if (currentFilter === 'ALL' || currentFilter === 'RESPONDERS') {
        allResponders.forEach(function (r) {
          var distText = '';
          if (typeof r.distance === 'number') {
            distText = r.distance < 1000
              ? 'Distance : ' + Math.round(r.distance) + ' m'
              : 'Distance : ' + (r.distance / 1000).toFixed(1) + ' km';
          }
          var desc = distText + (distText ? ' · ' : '') + 'ID ' + String(r.id).slice(0, 8);

          var popup = new mapboxgl.Popup({ offset: 22, closeButton: false })
            .setDOMContent(popupContent(COLORS.responder, 'Secouriste disponible', 'Secouriste actif', desc, null));

          var m = new mapboxgl.Marker(pinElement('pin--responder', ICON_SHIELD))
            .setLngLat([r.lon, r.lat])
            .setPopup(popup)
            .addTo(map);
          responderMarkers.push(m);
        });
      }

      // Incidents
      allIncidents.forEach(function (inc) {
        if (currentFilter === 'RESPONDERS') return;
        if (currentFilter === 'SEARCHING' && inc.status !== 'SEARCHING') return;
        if (currentFilter === 'IN_PROGRESS' && inc.status !== 'IN_PROGRESS') return;

        var isSearching = inc.status === 'SEARCHING';
        var color = isSearching ? COLORS.searching : COLORS.progress;
        var label = isSearching ? 'En attente de secours' : 'Intervention en cours';

        var popup = new mapboxgl.Popup({ offset: 22, closeButton: false })
          .setDOMContent(popupContent(color, label, 'Alerte #' + String(inc.id).slice(0, 8), inc.description, inc.id));

        var m = new mapboxgl.Marker(
          pinElement(isSearching ? 'pin--searching' : 'pin--progress', isSearching ? ICON_ALERT : ICON_NAV)
        )
          .setLngLat([inc.lon, inc.lat])
          .setPopup(popup)
          .addTo(map);
        incidentMarkers.push(m);
      });
    }

    window.setData = function (newResponders, newIncidents) {
      allResponders = newResponders || [];
      allIncidents = newIncidents || [];
      renderMarkers();
    };

    window.setFilter = function (filter) {
      currentFilter = filter;
      renderMarkers();
    };

    window.setUser = function (lon, lat) {
      userMarker.setLngLat([lon, lat]);
    };
  </script>
</body>
</html>
  `;
}

type FilterChipProps = {
  label: string;
  dotColor?: string;
  active: boolean;
  onPress: () => void;
};

function FilterChip({ label, dotColor, active, onPress }: FilterChipProps) {
  return (
    <TouchableOpacity
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      {dotColor ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function MapScreen() {
  const webViewRef = useRef<any>(null);
  const hasCenteredOnUser = useRef(false);
  const { deviceCoords, fetchCurrentPosition } = useLocation();
  const user = useAppSelector((state) => state.auth.user);
  const isResponder = user?.roles?.includes('RESPONDER') ?? false;

  const [responders, setResponders] = useState<NearbyResponderResponse[]>([]);
  const [incidents, setIncidents] = useState<IncidentResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isMapReady, setIsMapReady] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<IncidentResponse | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterType>('ALL');

  // Load nearby responders & active incidents
  const loadMapData = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      let lat = deviceCoords?.latitude ?? 48.8566;
      let lon = deviceCoords?.longitude ?? 2.3522;

      // 1. Fetch available responders
      try {
        const resResp = await LocationApis.getNearbyResponders(lat, lon, {
          radiusKm: 25,
          progressive: false,
        });
        setResponders(resResp.responders || []);
      } catch {
        setResponders([]);
      }

      // 2. Fetch active incidents (searching & in_progress)
      try {
        let activeInc: IncidentResponse[] = [];
        if (isResponder) {
          activeInc = await IncidentApis.getNearbyIncidents(lat, lon, 25);
        } else {
          // Normal user: fetch user's incidents
          const myInc = await IncidentApis.getMyIncidents();
          activeInc = myInc;
        }

        // Keep only unresolved incidents
        const unresolved = activeInc.filter(
          (i) => i.status === 'SEARCHING' || i.status === 'IN_PROGRESS'
        );
        setIncidents(unresolved);
      } catch {
        setIncidents([]);
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [deviceCoords, isResponder]);

  useEffect(() => {
    loadMapData();

    // Auto-refresh map data every 12 seconds in background
    const interval = setInterval(() => {
      loadMapData(true);
    }, 12000);

    return () => clearInterval(interval);
  }, [loadMapData]);

  // Center coordinates
  const centerLat = deviceCoords?.latitude ?? 48.8566;
  const centerLon = deviceCoords?.longitude ?? 2.3522;

  // Count badges
  const searchingCount = incidents.filter((i) => i.status === 'SEARCHING').length;
  const inProgressCount = incidents.filter((i) => i.status === 'IN_PROGRESS').length;
  const respondersCount = responders.length;
  const urgencesCount = searchingCount + inProgressCount;

  // Token et HTML (construit une seule fois : la carte ne se recharge plus)
  const mapboxToken = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim() ?? '';
  const hasMapboxToken = mapboxToken.startsWith('pk.');
  const mapHtml = useMemo(
    () => (hasMapboxToken ? buildMapHtml(mapboxToken, centerLat, centerLon) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasMapboxToken, mapboxToken]
  );

  // Pousse l'état courant (position, filtre, données) dans la carte
  useEffect(() => {
    if (!isMapReady || !webViewRef.current) return;

    const resJson = JSON.stringify(
      responders.map((r, idx) => ({
        id: r.responderId,
        lat: r.latitude ?? (centerLat + Math.sin(idx + 1) * 0.01),
        lon: r.longitude ?? (centerLon + Math.cos(idx + 1) * 0.01),
        distance: r.distanceMeters,
      }))
    );
    const incJson = JSON.stringify(
      incidents.map((i) => ({
        id: i.id,
        lat: i.latitude,
        lon: i.longitude,
        status: i.status,
        description: i.description || 'Urgence signalée',
      }))
    );

    webViewRef.current.injectJavaScript(`
      if (window.setUser) { window.setUser(${centerLon}, ${centerLat}); }
      if (window.setFilter) { window.setFilter('${activeFilter}'); }
      if (window.setData) { window.setData(${resJson}, ${incJson}); }
      true;
    `);
  }, [isMapReady, responders, incidents, centerLat, centerLon, activeFilter]);

  // Au premier relevé GPS, on amène la caméra sur l'utilisateur
  useEffect(() => {
    if (!isMapReady || !deviceCoords || hasCenteredOnUser.current) return;
    hasCenteredOnUser.current = true;
    webViewRef.current?.injectJavaScript(`
      if (window.map) {
        window.map.flyTo({ center: [${deviceCoords.longitude}, ${deviceCoords.latitude}], zoom: 14 });
      }
      true;
    `);
  }, [isMapReady, deviceCoords]);

  // Recenter map on user GPS
  const handleRecenter = async () => {
    const coords = await fetchCurrentPosition();
    if (coords && webViewRef.current) {
      const script = `
        if (window.map) {
          window.map.flyTo({ center: [${coords.longitude}, ${coords.latitude}], zoom: 14 });
        }
        true;
      `;
      webViewRef.current.injectJavaScript(script);
    }
  };

  // Handle messages sent from Mapbox HTML (e.g. marker clicked)
  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'INCIDENT_CLICK') {
        const found = incidents.find((i) => i.id === data.incidentId);
        if (found) {
          setSelectedIncident(found);
          setIsDetailOpen(true);
        }
      }
    } catch {
      // ignore non-json messages
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      {/* En-tête rouge */}
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Carte</Text>
          <Text style={styles.subtitle}>
            {respondersCount} secouriste{respondersCount > 1 ? 's' : ''} · {urgencesCount} urgence
            {urgencesCount > 1 ? 's' : ''}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => loadMapData(false)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Actualiser la carte"
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={COLORS.signal} />
          ) : (
            <Ionicons name="reload" size={20} color={COLORS.signal} />
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.sheet}>
        {/* Filtres */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterContent}
        >
          <FilterChip
            label={`Tous (${respondersCount + urgencesCount})`}
            active={activeFilter === 'ALL'}
            onPress={() => setActiveFilter('ALL')}
          />
          <FilterChip
            label={`Secouristes (${respondersCount})`}
            dotColor={COLORS.responder}
            active={activeFilter === 'RESPONDERS'}
            onPress={() => setActiveFilter('RESPONDERS')}
          />
          <FilterChip
            label={`En attente (${searchingCount})`}
            dotColor={COLORS.searching}
            active={activeFilter === 'SEARCHING'}
            onPress={() => setActiveFilter('SEARCHING')}
          />
          <FilterChip
            label={`En cours (${inProgressCount})`}
            dotColor={COLORS.inProgress}
            active={activeFilter === 'IN_PROGRESS'}
            onPress={() => setActiveFilter('IN_PROGRESS')}
          />
        </ScrollView>

        {/* Carte */}
        <View style={styles.mapContainer}>
          {hasMapboxToken ? (
            <RNCWebView
              ref={webViewRef}
              originWhitelist={['*']}
              source={{ html: mapHtml }}
              onMessage={handleMessage}
              onLoadEnd={() => setIsMapReady(true)}
              style={styles.webView}
              javaScriptEnabled
              domStorageEnabled
              startInLoadingState
              renderLoading={() => (
                <View style={styles.overlay}>
                  <ActivityIndicator size="large" color={COLORS.signal} />
                  <Text style={styles.overlayText}>Chargement de la carte…</Text>
                </View>
              )}
            />
          ) : (
            <View style={styles.overlay}>
              <Text style={styles.overlayTitle}>Carte indisponible</Text>
              <Text style={styles.overlayText}>
                Renseignez EXPO_PUBLIC_MAPBOX_TOKEN avec un token public Mapbox (pk.) dans
                mobile/.env, puis relancez Expo.
              </Text>
            </View>
          )}

          {hasMapboxToken && (
            <TouchableOpacity
              style={styles.recenterBtn}
              onPress={handleRecenter}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Recentrer sur ma position"
            >
              <Ionicons name="locate" size={24} color={COLORS.ink} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Incident Detail Modal when tapped from map */}
      <IncidentDetailModal
        visible={isDetailOpen}
        incident={selectedIncident}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedIncident(null);
          loadMapData();
        }}
      />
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
  title: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.8,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 15,
    color: 'rgba(255,255,255,0.85)',
  },
  refreshBtn: {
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

  // Filtres
  filterScroll: {
    flexGrow: 0,
  },
  filterContent: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 14,
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.chip,
  },
  chipActive: {
    backgroundColor: COLORS.ink,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.muted,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 7,
  },

  // Carte
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  webView: {
    flex: 1,
    backgroundColor: COLORS.chip,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  overlayTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 6,
    textAlign: 'center',
  },
  overlayText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
    textAlign: 'center',
  },
  recenterBtn: {
    position: 'absolute',
    right: 16,
    bottom: 20,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#16181D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
});