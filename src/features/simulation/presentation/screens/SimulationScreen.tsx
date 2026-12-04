import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { useNavigation } from '@react-navigation/native';
import { useAppSelector } from '@/src/core/redux/hooks';
import IncidentApis from '@/src/features/incidents/apis/IncidentApis';
import { IncidentResponse } from '@/src/features/incidents/models/IncidentModels';
import { useSimulation } from '../../hooks/useSimulation';
import {
  SimulatedResponder,
  SimulatedResponderStatus,
  SimulationStatus,
} from '../../models/SimulationModels';

const RNCWebView = WebView as any;

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  line: '#E6E8EC',
  chip: '#F3F4F6',
  enRoute: '#2563EB',
  approaching: '#C77700',
  arrived: '#1F9D6B',
};

const STATUS_COLOR: Record<SimulatedResponderStatus, string> = {
  EN_ROUTE: COLORS.enRoute,
  APPROACHING: COLORS.approaching,
  ARRIVED: COLORS.arrived,
};

const STATUS_LABEL: Record<SimulatedResponderStatus, string> = {
  EN_ROUTE: 'En route',
  APPROACHING: 'En approche',
  ARRIVED: 'Sur place',
};

const RUN_LABEL: Record<SimulationStatus, string> = {
  RUNNING: 'En cours',
  PAUSED: 'En pause',
  COMPLETED: 'Terminée',
  STOPPED: 'Arrêtée',
};

const TIME_SCALES = [1, 5, 10, 30, 60];

// Même position par défaut que l'écran Carte quand le GPS n'est pas disponible
const FALLBACK_CENTER = { lat: 48.8566, lon: 2.3522 };

type Target = { kind: 'center' } | { kind: 'incident'; incident: IncidentResponse };

/* =========================================================
   FORMATAGE
========================================================= */

function formatDistance(meters: number) {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function formatDuration(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')}`;
  return `${m} min ${String(sec).padStart(2, '0')}`;
}

function responderNumber(label: string) {
  return label.split(' ').pop() ?? '?';
}

/* =========================================================
   CARTE (HTML Mapbox construit une seule fois)
========================================================= */

function buildMapHtml(token: string, lat: number, lon: number) {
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
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }

    .target {
      position: relative;
      width: 22px; height: 22px; border-radius: 50%;
      background: ${COLORS.signal};
      border: 3px solid #FFFFFF;
      box-shadow: 0 2px 8px rgba(22, 24, 29, 0.3);
    }
    .target::after {
      content: ''; position: absolute; inset: -3px; border-radius: 50%;
      border: 2px solid ${COLORS.signal};
      animation: pulse 1.8s ease-out infinite;
    }
    @keyframes pulse {
      0%   { transform: scale(1);   opacity: 0.8; }
      100% { transform: scale(2.4); opacity: 0; }
    }

    .resp {
      position: relative;
      width: 30px; height: 30px; border-radius: 50%;
      border: 3px solid #FFFFFF;
      display: flex; align-items: center; justify-content: center;
      color: #FFFFFF; font-size: 12px; font-weight: 800;
      box-shadow: 0 2px 8px rgba(22, 24, 29, 0.3);
      transition: background-color 0.4s;
    }
    /* Cap du secouriste : petit triangle tournant autour du repère */
    .resp-heading { position: absolute; inset: -11px; pointer-events: none; }
    .resp-heading::before {
      content: ''; position: absolute; top: 0; left: 50%;
      transform: translateX(-50%);
      border-left: 5px solid transparent; border-right: 5px solid transparent;
      border-bottom: 7px solid var(--c);
    }
    .resp--arrived .resp-heading { display: none; }

    /* Viseur affiché quand la cible est le centre de la carte */
    #crosshair {
      position: absolute; top: 50%; left: 50%;
      width: 34px; height: 34px; margin: -17px 0 0 -17px;
      pointer-events: none; display: none;
    }
    #crosshair::before, #crosshair::after {
      content: ''; position: absolute; background: ${COLORS.signal};
    }
    #crosshair::before { left: 16px; top: 0; width: 2px; height: 34px; }
    #crosshair::after  { top: 16px; left: 0; height: 2px; width: 34px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <div id="crosshair"></div>

  <script>
    var STATUS_COLORS = {
      EN_ROUTE: '${COLORS.enRoute}',
      APPROACHING: '${COLORS.approaching}',
      ARRIVED: '${COLORS.arrived}'
    };
    var EMPTY = { type: 'FeatureCollection', features: [] };

    function post(msg) {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    }

    mapboxgl.accessToken = '${token}';
    var map = new mapboxgl.Map({
      container: 'map',
      style: 'mapbox://styles/mapbox/light-v11',
      center: [${lon}, ${lat}],
      zoom: 13,
      attributionControl: false
    });
    window.map = map;

    var ready = false;
    var pending;
    var markers = {};
    var targetMarker = null;
    var lastSimId = null;

    map.on('load', function () {
      // Zone d'apparition (couronne ST_Difference)
      map.addSource('spawn', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'spawn-fill', type: 'fill', source: 'spawn',
        paint: { 'fill-color': '${COLORS.enRoute}', 'fill-opacity': 0.05 } });
      map.addLayer({ id: 'spawn-line', type: 'line', source: 'spawn',
        paint: { 'line-color': '${COLORS.enRoute}', 'line-opacity': 0.35, 'line-width': 1.5, 'line-dasharray': [2, 2] } });

      // Périmètre d'approche (ST_Buffer)
      map.addSource('perimeter', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'perimeter-fill', type: 'fill', source: 'perimeter',
        paint: { 'fill-color': '${COLORS.signal}', 'fill-opacity': 0.08 } });
      map.addLayer({ id: 'perimeter-line', type: 'line', source: 'perimeter',
        paint: { 'line-color': '${COLORS.signal}', 'line-opacity': 0.5, 'line-width': 1.5 } });

      // Itinéraires planifiés (pointillés) et traces parcourues (traits pleins)
      map.addSource('routes', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'routes-line', type: 'line', source: 'routes',
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#737B8A', 'line-opacity': 0.6, 'line-width': 2, 'line-dasharray': [1.5, 2] } });
      map.addSource('paths', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'paths-line', type: 'line', source: 'paths',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-opacity': 0.9 } });

      ready = true;
      if (pending !== undefined) { apply(pending); pending = undefined; }
    });

    map.on('moveend', function () {
      var c = map.getCenter();
      post({ type: 'CENTER', lat: c.lat, lon: c.lng });
    });

    function feature(geometry, props) {
      return { type: 'Feature', geometry: geometry, properties: props || {} };
    }
    function collection(features) {
      return { type: 'FeatureCollection', features: features };
    }

    // Déplacement fluide d'un repère entre deux positions reçues du serveur
    function animateTo(marker, lng, lat) {
      var from = marker.getLngLat();
      var start = performance.now();
      var duration = 900;
      if (marker._raf) cancelAnimationFrame(marker._raf);
      function step(now) {
        var t = Math.min(1, (now - start) / duration);
        marker.setLngLat([from.lng + (lng - from.lng) * t, from.lat + (lat - from.lat) * t]);
        if (t < 1) marker._raf = requestAnimationFrame(step);
      }
      marker._raf = requestAnimationFrame(step);
    }

    function fitToGeometry(geometry) {
      if (!geometry || !geometry.coordinates) return;
      var bounds = new mapboxgl.LngLatBounds();
      (function walk(c) {
        if (typeof c[0] === 'number') { bounds.extend(c); return; }
        c.forEach(walk);
      })(geometry.coordinates);
      if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 40, duration: 800 });
    }

    function clearAll() {
      ['spawn', 'perimeter', 'routes', 'paths'].forEach(function (id) {
        map.getSource(id).setData(EMPTY);
      });
      Object.keys(markers).forEach(function (id) { markers[id].remove(); });
      markers = {};
      if (targetMarker) { targetMarker.remove(); targetMarker = null; }
      lastSimId = null;
    }

    function apply(sim) {
      if (!sim) { clearAll(); return; }

      map.getSource('spawn').setData(sim.spawnZone ? feature(sim.spawnZone) : EMPTY);
      map.getSource('perimeter').setData(sim.approachPerimeter ? feature(sim.approachPerimeter) : EMPTY);
      map.getSource('routes').setData(collection(
        sim.responders.filter(function (r) { return r.route && r.status !== 'ARRIVED'; })
          .map(function (r) { return feature(r.route); })
      ));
      map.getSource('paths').setData(collection(
        sim.responders.filter(function (r) { return r.traveledPath; })
          .map(function (r) { return feature(r.traveledPath, { color: STATUS_COLORS[r.status] }); })
      ));

      var target = [sim.targetLongitude, sim.targetLatitude];
      if (!targetMarker) {
        var el = document.createElement('div');
        el.className = 'target';
        targetMarker = new mapboxgl.Marker(el).setLngLat(target).addTo(map);
      } else {
        targetMarker.setLngLat(target);
      }

      var seen = {};
      sim.responders.forEach(function (r) {
        seen[r.id] = true;
        var color = STATUS_COLORS[r.status] || STATUS_COLORS.EN_ROUTE;
        var m = markers[r.id];
        if (!m) {
          var el = document.createElement('div');
          el.className = 'resp';
          var heading = document.createElement('div');
          heading.className = 'resp-heading';
          var num = document.createElement('span');
          num.textContent = String(r.label).split(' ').pop();
          el.appendChild(heading);
          el.appendChild(num);
          m = new mapboxgl.Marker(el).setLngLat([r.longitude, r.latitude]).addTo(map);
          m._heading = heading;
          markers[r.id] = m;
        } else {
          animateTo(m, r.longitude, r.latitude);
        }
        var root = m.getElement();
        root.style.background = color;
        root.style.setProperty('--c', color);
        root.classList.toggle('resp--arrived', r.status === 'ARRIVED');
        if (typeof r.headingDeg === 'number') {
          m._heading.style.transform = 'rotate(' + r.headingDeg + 'deg)';
        }
      });
      Object.keys(markers).forEach(function (id) {
        if (!seen[id]) { markers[id].remove(); delete markers[id]; }
      });

      if (sim.id !== lastSimId) {
        lastSimId = sim.id;
        fitToGeometry(sim.spawnZone);
      }
    }

    window.setSimulation = function (sim) {
      if (!ready) { pending = sim; return; }
      apply(sim);
    };

    window.setPickMode = function (enabled) {
      document.getElementById('crosshair').style.display = enabled ? 'block' : 'none';
    };

    window.flyTo = function (lon, lat) {
      map.flyTo({ center: [lon, lat], zoom: 14 });
    };
  </script>
</body>
</html>
  `;
}

/* =========================================================
   PETITS COMPOSANTS
========================================================= */

type StepperProps = {
  label: string;
  value: string;
  onDecrement: () => void;
  onIncrement: () => void;
  canDecrement: boolean;
  canIncrement: boolean;
};

function Stepper({ label, value, onDecrement, onIncrement, canDecrement, canIncrement }: StepperProps) {
  return (
    <View style={styles.stepperRow}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperControls}>
        <TouchableOpacity
          style={[styles.stepperBtn, !canDecrement && styles.disabled]}
          onPress={onDecrement}
          disabled={!canDecrement}
          accessibilityRole="button"
          accessibilityLabel={`Diminuer ${label}`}
        >
          <Ionicons name="remove" size={18} color={COLORS.ink} />
        </TouchableOpacity>
        <Text style={styles.stepperValue}>{value}</Text>
        <TouchableOpacity
          style={[styles.stepperBtn, !canIncrement && styles.disabled]}
          onPress={onIncrement}
          disabled={!canIncrement}
          accessibilityRole="button"
          accessibilityLabel={`Augmenter ${label}`}
        >
          <Ionicons name="add" size={18} color={COLORS.ink} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

type ChipProps = { label: string; active: boolean; onPress: () => void; icon?: React.ComponentProps<typeof Ionicons>['name'] };

function Chip({ label, active, onPress, icon }: ChipProps) {
  return (
    <TouchableOpacity
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      {icon ? (
        <Ionicons name={icon} size={14} color={active ? '#FFFFFF' : COLORS.muted} style={styles.chipIcon} />
      ) : null}
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function ResponderRow({ responder }: { responder: SimulatedResponder }) {
  const color = STATUS_COLOR[responder.status];
  const arrived = responder.status === 'ARRIVED';

  const detail = arrived
    ? `Arrivé ${responder.arrivalRank === 1 ? 'en premier' : `#${responder.arrivalRank}`} · ${formatDuration(
        responder.arrivedAfterSeconds ?? 0
      )} · ${formatDistance(responder.traveledMeters)} parcourus`
    : `${formatDistance(responder.remainingMeters)} restants · arrivée dans ${formatDuration(
        responder.etaSeconds ?? 0
      )}`;

  return (
    <View style={styles.respRow}>
      <View style={[styles.respBadge, { backgroundColor: color }]}>
        <Text style={styles.respBadgeText}>{responderNumber(responder.label)}</Text>
      </View>
      <View style={styles.respContent}>
        <View style={styles.respHeader}>
          <Text style={styles.respTitle}>{responder.label}</Text>
          <Text style={[styles.respStatus, { color }]}>{STATUS_LABEL[responder.status]}</Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.round(Math.min(1, responder.progress) * 100)}%`, backgroundColor: color },
            ]}
          />
        </View>
        <Text style={styles.respDetail}>{detail}</Text>
      </View>
    </View>
  );
}

/* =========================================================
   ÉCRAN
========================================================= */

export default function SimulationScreen() {
  const navigation = useNavigation<any>();
  const webViewRef = useRef<any>(null);
  const deviceCoords = useAppSelector((state) => state.geolocation.deviceCoords);

  // Centre initial figé au montage (la carte n'est construite qu'une fois)
  const [initialCenter] = useState(() =>
    deviceCoords ? { lat: deviceCoords.latitude, lon: deviceCoords.longitude } : FALLBACK_CENTER
  );
  // Centre courant, mis à jour par la carte à chaque déplacement
  const mapCenter = useRef(initialCenter);

  const { simulation, isStarting, isActing, error, clearError, start, pause, resume, stop, reset } =
    useSimulation();

  const [isMapReady, setIsMapReady] = useState(false);
  const [incidents, setIncidents] = useState<IncidentResponse[]>([]);
  const [target, setTarget] = useState<Target>({ kind: 'center' });

  // Paramètres
  const [respondersCount, setRespondersCount] = useState(5);
  const [radiusKm, setRadiusKm] = useState(3);
  const [speedKmh, setSpeedKmh] = useState(40);
  const [timeScale, setTimeScale] = useState(10);

  // Incidents actifs proposés comme cibles
  useEffect(() => {
    IncidentApis.getNearbyIncidents(initialCenter.lat, initialCenter.lon, 100)
      .then((list) => setIncidents(list.slice(0, 10)))
      .catch(() => setIncidents([]));
  }, [initialCenter]);

  // Erreurs affichées une seule fois
  useEffect(() => {
    if (!error) return;
    Alert.alert('Simulation', error);
    clearError();
  }, [error, clearError]);

  const mapboxToken = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim() ?? '';
  const hasMapboxToken = mapboxToken.startsWith('pk.');
  const mapHtml = useMemo(
    () => (hasMapboxToken ? buildMapHtml(mapboxToken, initialCenter.lat, initialCenter.lon) : ''),
    [hasMapboxToken, mapboxToken, initialCenter]
  );

  const inject = (script: string) => {
    webViewRef.current?.injectJavaScript(`${script}; true;`);
  };

  // Pousse l'état de la simulation dans la carte
  useEffect(() => {
    if (!isMapReady) return;
    inject(`window.setSimulation && window.setSimulation(${JSON.stringify(simulation)})`);
  }, [isMapReady, simulation]);

  // Viseur visible seulement quand on choisit un point sur la carte
  const pickMode = !simulation && target.kind === 'center';
  useEffect(() => {
    if (!isMapReady) return;
    inject(`window.setPickMode && window.setPickMode(${pickMode})`);
  }, [isMapReady, pickMode]);

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'CENTER') {
        mapCenter.current = { lat: data.lat, lon: data.lon };
      }
    } catch {
      // message non JSON : ignoré
    }
  };

  const selectIncident = (incident: IncidentResponse) => {
    setTarget({ kind: 'incident', incident });
    inject(`window.flyTo && window.flyTo(${incident.longitude}, ${incident.latitude})`);
  };

  const handleStart = () => {
    const base = {
      respondersCount,
      spawnRadiusMeters: radiusKm * 1000,
      speedKmh,
      timeScale,
    };
    start(
      target.kind === 'incident'
        ? { ...base, incidentId: target.incident.id }
        : { ...base, latitude: mapCenter.current.lat, longitude: mapCenter.current.lon }
    );
  };

  const isFinished = simulation?.status === 'COMPLETED' || simulation?.status === 'STOPPED';
  const firstArrival = simulation?.responders.find((r) => r.arrivalRank === 1);

  const subtitle = simulation
    ? `${RUN_LABEL[simulation.status]} · ${simulation.arrivedCount}/${simulation.respondersCount} sur place`
    : 'Déplacement des secouristes (PostGIS)';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      {/* En-tête rouge */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <Ionicons name="chevron-back" size={22} color={COLORS.signal} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.title}>Simulation</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </View>

      <View style={styles.sheet}>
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
                </View>
              )}
            />
          ) : (
            <View style={styles.overlay}>
              <Text style={styles.overlayTitle}>Carte indisponible</Text>
              <Text style={styles.overlayText}>
                Renseignez EXPO_PUBLIC_MAPBOX_TOKEN dans mobile/.env, puis relancez Expo.
              </Text>
            </View>
          )}

          {pickMode && hasMapboxToken ? (
            <View style={styles.mapHint} pointerEvents="none">
              <Text style={styles.mapHintText}>Déplacez la carte : la cible est au centre</Text>
            </View>
          ) : null}
        </View>

        {/* Panneau */}
        <ScrollView
          style={styles.panel}
          contentContainerStyle={styles.panelContent}
          showsVerticalScrollIndicator={false}
        >
          {!simulation ? (
            <>
              <Text style={styles.sectionTitle}>Cible</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                <Chip
                  label="Centre de la carte"
                  icon="locate"
                  active={target.kind === 'center'}
                  onPress={() => setTarget({ kind: 'center' })}
                />
                {incidents.map((incident) => (
                  <Chip
                    key={incident.id}
                    label={`Alerte #${incident.id.slice(0, 6)}`}
                    icon="warning-outline"
                    active={target.kind === 'incident' && target.incident.id === incident.id}
                    onPress={() => selectIncident(incident)}
                  />
                ))}
              </ScrollView>

              <Text style={[styles.sectionTitle, styles.sectionSpaced]}>Paramètres</Text>
              <Stepper
                label="Secouristes"
                value={String(respondersCount)}
                onDecrement={() => setRespondersCount((v) => Math.max(1, v - 1))}
                onIncrement={() => setRespondersCount((v) => Math.min(20, v + 1))}
                canDecrement={respondersCount > 1}
                canIncrement={respondersCount < 20}
              />
              <Stepper
                label="Rayon de départ"
                value={`${String(radiusKm).replace('.', ',')} km`}
                onDecrement={() => setRadiusKm((v) => Math.max(0.5, v - 0.5))}
                onIncrement={() => setRadiusKm((v) => Math.min(10, v + 0.5))}
                canDecrement={radiusKm > 0.5}
                canIncrement={radiusKm < 10}
              />
              <Stepper
                label="Vitesse moyenne"
                value={`${speedKmh} km/h`}
                onDecrement={() => setSpeedKmh((v) => Math.max(10, v - 10))}
                onIncrement={() => setSpeedKmh((v) => Math.min(120, v + 10))}
                canDecrement={speedKmh > 10}
                canIncrement={speedKmh < 120}
              />
              <View style={styles.stepperRow}>
                <Text style={styles.stepperLabel}>Accélération</Text>
                <View style={styles.scaleRow}>
                  {TIME_SCALES.map((scale) => (
                    <TouchableOpacity
                      key={scale}
                      style={[styles.scaleChip, timeScale === scale && styles.chipActive]}
                      onPress={() => setTimeScale(scale)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: timeScale === scale }}
                    >
                      <Text style={[styles.chipText, timeScale === scale && styles.chipTextActive]}>×{scale}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, (isStarting || !hasMapboxToken) && styles.disabled]}
                onPress={handleStart}
                disabled={isStarting || !hasMapboxToken}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                {isStarting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="play" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Lancer la simulation</Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <>
              {/* Chiffres clés */}
              <View style={styles.statsRow}>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{formatDuration(simulation.simulatedElapsedSeconds)}</Text>
                  <Text style={styles.statLabel}>Temps simulé</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>
                    {simulation.arrivedCount}/{simulation.respondersCount}
                  </Text>
                  <Text style={styles.statLabel}>Sur place</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>
                    {firstArrival ? formatDuration(firstArrival.arrivedAfterSeconds ?? 0) : '—'}
                  </Text>
                  <Text style={styles.statLabel}>1ʳᵉ arrivée</Text>
                </View>
              </View>

              {/* Commandes */}
              <View style={styles.controlsRow}>
                {isFinished ? (
                  <TouchableOpacity
                    style={[styles.primaryBtn, styles.flex]}
                    onPress={reset}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                  >
                    <Ionicons name="refresh" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Nouvelle simulation</Text>
                  </TouchableOpacity>
                ) : (
                  <>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, styles.flex, isActing && styles.disabled]}
                      onPress={simulation.status === 'RUNNING' ? pause : resume}
                      disabled={isActing}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                    >
                      <Ionicons
                        name={simulation.status === 'RUNNING' ? 'pause' : 'play'}
                        size={18}
                        color={COLORS.ink}
                      />
                      <Text style={styles.secondaryBtnText}>
                        {simulation.status === 'RUNNING' ? 'Pause' : 'Reprendre'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.dangerBtn, styles.flex, isActing && styles.disabled]}
                      onPress={stop}
                      disabled={isActing}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                    >
                      <Ionicons name="stop" size={18} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>Arrêter</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>

              {/* Légende */}
              <View style={styles.legend}>
                {(Object.keys(STATUS_LABEL) as SimulatedResponderStatus[]).map((status) => (
                  <View key={status} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: STATUS_COLOR[status] }]} />
                    <Text style={styles.legendText}>{STATUS_LABEL[status]}</Text>
                  </View>
                ))}
              </View>

              {/* Secouristes */}
              {simulation.responders.map((responder) => (
                <ResponderRow key={responder.id} responder={responder} />
              ))}
            </>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.signal },
  flex: { flex: 1 },
  disabled: { opacity: 0.4 },

  // En-tête
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 28,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1 },
  title: { fontSize: 30, lineHeight: 35, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.8 },
  subtitle: { marginTop: 4, fontSize: 15, color: 'rgba(255,255,255,0.85)' },

  // Feuille blanche
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },

  // Carte
  mapContainer: { flex: 1, position: 'relative' },
  webView: { flex: 1, backgroundColor: COLORS.chip },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  overlayTitle: { fontSize: 17, fontWeight: '700', color: COLORS.ink, textAlign: 'center' },
  overlayText: { marginTop: 8, fontSize: 14, lineHeight: 20, color: COLORS.muted, textAlign: 'center' },
  mapHint: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(22,24,29,0.82)',
  },
  mapHintText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

  // Panneau
  panel: {
    flexGrow: 0,
    maxHeight: 390,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.line,
  },
  panelContent: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 28 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  sectionSpaced: { marginTop: 18 },

  // Puces
  chipRow: { gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.chip,
  },
  chipActive: { backgroundColor: COLORS.ink },
  chipIcon: { marginRight: 6 },
  chipText: { fontSize: 14, fontWeight: '600', color: COLORS.muted },
  chipTextActive: { color: '#FFFFFF' },

  // Réglages
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  stepperLabel: { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepperBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: { minWidth: 70, textAlign: 'center', fontSize: 15, fontWeight: '700', color: COLORS.ink },
  scaleRow: { flexDirection: 'row', gap: 6 },
  scaleChip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, backgroundColor: COLORS.chip },

  // Boutons
  primaryBtn: {
    marginTop: 18,
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.chip,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnText: { color: COLORS.ink, fontSize: 15, fontWeight: '700' },
  dangerBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.signal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  controlsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },

  // Statistiques
  statsRow: { flexDirection: 'row', marginBottom: 14 },
  stat: { flex: 1 },
  statValue: { fontSize: 20, fontWeight: '800', color: COLORS.ink, letterSpacing: -0.4 },
  statLabel: { marginTop: 2, fontSize: 13, color: COLORS.muted },

  // Légende
  legend: { flexDirection: 'row', gap: 16, marginTop: 16, marginBottom: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 13, color: COLORS.muted },

  // Secouristes
  respRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.line,
  },
  respBadge: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  respBadgeText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  respContent: { flex: 1 },
  respHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  respTitle: { fontSize: 15, fontWeight: '700', color: COLORS.ink },
  respStatus: { fontSize: 13, fontWeight: '700' },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: COLORS.chip, marginTop: 8, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  respDetail: { marginTop: 6, fontSize: 13, color: COLORS.muted },
});
