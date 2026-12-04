import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  AppStateStatus,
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
import { useIsFocused, useNavigation } from '@react-navigation/native';

import useLocation from '@/src/features/geolocation/hooks/useLocation';
import DemoMoveConfigModal from '@/src/features/demo/presentation/components/DemoMoveConfigModal';
import DemoMovementSimulator from '@/src/features/demo/services/DemoMovementSimulator';
import LocationApis from '@/src/features/geolocation/apis/LocationApis';
import IncidentApis from '@/src/features/incidents/apis/IncidentApis';
import RealtimeService from '@/src/features/incidents/services/RealtimeService';
import {
  IncidentResponse,
  ResponderStatus,
} from '@/src/features/incidents/models/IncidentModels';
import IncidentDetailModal from '@/src/features/incidents/presentation/components/IncidentDetailModal';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import ENDPOINT from '@/src/core/constants/endpoints';
import { APP_ROUTES } from '@/src/core/constants/appRoutes';
import RescueZoneApis from '@/src/features/rescueZones/apis/RescueZoneApis';
import {
  buildClosedGeoJsonPolygon,
  extractExteriorVertices,
  getPolygonBounds,
  RescueZoneResponse,
  RISK_LEVEL_META,
} from '@/src/features/rescueZones/models/RescueZoneModels';
import {
  cancelMapPolygonPicker,
  confirmMapPolygonPicker,
  setFocusedZoneId,
  setZones,
} from '@/src/features/rescueZones/presentation/redux/rescueZoneSlice';
import { useRescueZones } from '@/src/features/rescueZones/hooks/useRescueZones';
import RescueZoneDetailModal from '@/src/features/rescueZones/presentation/components/RescueZoneDetailModal';
import { setMyInterventions } from '@/src/features/incidents/presentation/redux/incidentSlice';
import { usePlannedRoute } from '@/src/features/map/hooks/usePlannedRoute';
import {
  formatRouteDistance,
  formatRouteDuration,
} from '@/src/features/map/utils/routeGeometryUtils';
import ToastService from '@/src/core/components/ToastService';

const RNCWebView = WebView as any;

type FilterType = 'ALL' | 'RESPONDERS' | 'SEARCHING' | 'IN_PROGRESS';

type MapResponderMarker = {
  id: string;
  lat: number;
  lon: number;
  distance?: number;
  routeLengthMeters?: number;
  kind: 'AVAILABLE' | 'ASSIGNED';
  status?: ResponderStatus;
  recordedAt?: string | null;
};

type MapRouteLine = {
  id: string;
  geoJson: { type: string; coordinates: number[][] };
};

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  line: '#E6E8EC',
  chip: '#F3F4F6',
  responder: '#1F9D6B',
  assigned: '#0F766E',
  searching: '#C77700',
  inProgress: '#2563EB',
};

const formatDistance = (meters?: number): string => {
  if (typeof meters !== 'number' || Number.isNaN(meters)) return '';
  return meters < 1000
    ? `${Math.round(meters)} m`
    : `${(meters / 1000).toFixed(1)} km`;
};

const formatAge = (iso?: string | null): string => {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return `il y a ${diffSec} s`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `il y a ${diffMin} min`;
  return `il y a ${Math.round(diffMin / 60)} h`;
};

const extractErrorDetails = (err: unknown): Record<string, unknown> => {
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>;
    return {
      name: typeof e.name === 'string' ? e.name : 'UnknownError',
      message: typeof e.message === 'string' ? e.message : String(err),
      code: e.code ?? null,
      details: e.details ?? null,
      stack: typeof e.stack === 'string' ? e.stack : undefined,
    };
  }
  return { message: String(err) };
};

const logMapError = (
  step: string,
  err: unknown,
  context: Record<string, unknown> = {}
) => {
  const payload = {
    timestamp: new Date().toISOString(),
    apiBaseUrl: ENDPOINT.baseUrl,
    ...context,
    error: extractErrorDetails(err),
  };
  console.error(`[MapScreen] ${step} failed: ${JSON.stringify(payload, null, 2)}`);
};

function buildMapHtml(
  token: string,
  lat: number,
  lon: number,
  initialIsResponder: boolean
) {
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
    .pin--assigned  { background: ${COLORS.assigned}; }
    .pin--searching { background: ${COLORS.searching}; }
    .pin--progress  { background: ${COLORS.inProgress}; }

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

    .user-dot {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: ${COLORS.ink};
      border: 3px solid #FFFFFF;
      box-shadow: 0 0 0 6px rgba(22, 24, 29, 0.12);
    }

    .pin--self {
      border: 3.5px solid #F59E0B;
      box-shadow: 0 0 0 2.5px #FFFFFF, 0 3px 10px rgba(22, 24, 29, 0.35);
      z-index: 10;
    }

    .draw-vertex {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: ${COLORS.signal};
      color: #FFFFFF;
      border: 2.5px solid #FFFFFF;
      font-size: 11px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 6px rgba(22, 24, 29, 0.35);
      cursor: grab;
    }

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
    .popup-desc { margin-top: 4px; font-size: 13px; line-height: 19px; color: ${COLORS.muted}; }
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
      assigned: '${COLORS.assigned}',
      searching: '${COLORS.searching}',
      progress: '${COLORS.inProgress}'
    };

    var ICON_PERSON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
    var ICON_SIREN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18v-6a5 5 0 0 1 10 0v6"/><rect x="5" y="18" width="14" height="3" rx="1"/><path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/></svg>';

    mapboxgl.accessToken = '${token}';

    var map = new mapboxgl.Map({
      container: 'map',
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [${lon}, ${lat}],
      zoom: 13,
      attributionControl: true
    });
    window.map = map;

    map.addControl(
      new mapboxgl.NavigationControl({ showZoom: false, showCompass: true, visualizePitch: false }),
      'top-right'
    );

    var isSelfResponder = ${initialIsResponder ? 'true' : 'false'};
    var selfUserId = null;

    function buildSelfElement() {
      if (isSelfResponder) {
        var el = document.createElement('div');
        el.className = 'pin pin--responder pin--self';
        el.innerHTML = ICON_PERSON;
        return el;
      }
      var dot = document.createElement('div');
      dot.className = 'user-dot';
      return dot;
    }

    var userCoords = [${lon}, ${lat}];
    var userMarker = new mapboxgl.Marker(buildSelfElement()).setLngLat(userCoords).addTo(map);

    var allResponders = [];
    var allIncidents = [];
    var allRoutes = [];
    var plannedRouteGeoJson = null;
    var demoRouteGeoJson = null;
    var allZonesGeoJson = { type: 'FeatureCollection', features: [] };
    var zonesVisible = true;
    var currentFilter = 'ALL';
    var responderMarkers = [];
    var incidentMarkers = [];
    var mapLoaded = false;

    var isDrawingMode = false;
    var drawVertices = [];
    var drawColor = '${COLORS.signal}';
    var drawMarkers = [];

    map.on('load', function () {
      mapLoaded = true;

      // Couche dédiée RescueZones (polygones GeoJSON)
      map.addSource('rescue-zones', {
        type: 'geojson',
        data: allZonesGeoJson
      });
      map.addLayer({
        id: 'rescue-zones',
        type: 'fill',
        source: 'rescue-zones',
        layout: {
          visibility: zonesVisible ? 'visible' : 'none'
        },
        paint: {
          'fill-color': [
            'match',
            ['get', 'riskLevel'],
            'LOW', '#1F9D6B',
            'MEDIUM', '#EAB308',
            'HIGH', '#F97316',
            'CRITICAL', '#D72638',
            '#596070'
          ],
          'fill-opacity': ['case', ['==', ['get', 'active'], false], 0.08, 0.22]
        }
      });
      map.addLayer({
        id: 'rescue-zones-outline',
        type: 'line',
        source: 'rescue-zones',
        layout: {
          visibility: zonesVisible ? 'visible' : 'none'
        },
        paint: {
          'line-color': [
            'match',
            ['get', 'riskLevel'],
            'LOW', '#1F9D6B',
            'MEDIUM', '#EAB308',
            'HIGH', '#F97316',
            'CRITICAL', '#D72638',
            '#596070'
          ],
          'line-width': 2.5,
          'line-opacity': ['case', ['==', ['get', 'active'], false], 0.45, 0.9]
        }
      });

      // Couche dédiée à l'itinéraire routier planifié (Mapbox Directions)
      map.addSource('planned-route-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });
      map.addLayer({
        id: 'planned-route-layer',
        type: 'line',
        source: 'planned-route-source',
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
          visibility: 'none'
        },
        paint: {
          'line-color': '#2563EB',
          'line-width': 5,
          'line-opacity': 0.92
        }
      });

      map.addSource('mission-routes', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });
      map.addLayer({
        id: 'mission-routes-layer',
        type: 'line',
        source: 'mission-routes',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '${COLORS.assigned}',
          'line-width': 4,
          'line-opacity': 0.85
        }
      });

      // Couche dédiée au tracé simulé en mode DEMO
      map.addSource('demo-route-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });
      map.addLayer({
        id: 'demo-route-layer',
        type: 'line',
        source: 'demo-route-source',
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
          visibility: 'none'
        },
        paint: {
          'line-color': '#7C3AED',
          'line-width': 4,
          'line-dasharray': [2, 1.5],
          'line-opacity': 0.9
        }
      });

      // Couche temporaire pour le tracé interactif du polygone admin
      map.addSource('zone-draw-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });
      map.addLayer({
        id: 'zone-draw-fill',
        type: 'fill',
        source: 'zone-draw-source',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: {
          'fill-color': drawColor,
          'fill-opacity': 0.28
        }
      });
      map.addLayer({
        id: 'zone-draw-line',
        type: 'line',
        source: 'zone-draw-source',
        paint: {
          'line-color': drawColor,
          'line-width': 3,
          'line-dasharray': [2, 1.5]
        }
      });

      map.on('click', 'rescue-zones', function (e) {
        if (isDrawingMode) return;
        if (!e.features || e.features.length === 0) return;
        var props = e.features[0].properties || {};
        if (props.id && window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'ZONE_CLICK',
            zoneId: props.id
          }));
        }
      });

      map.on('click', function (e) {
        if (!isDrawingMode) return;
        drawVertices.push([e.lngLat.lng, e.lngLat.lat]);
        renderDrawPolygon();
        notifyDrawVertices();
      });

      renderZones();
      renderPlannedRoute();
      renderDemoRoute();
      renderRoutes();
      renderDrawPolygon();
    });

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
      el.innerHTML = iconSvg;
      return el;
    }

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

    function renderPlannedRoute() {
      if (!mapLoaded || !map.getSource('planned-route-source')) return;
      var hasRoute =
        plannedRouteGeoJson &&
        plannedRouteGeoJson.type === 'LineString' &&
        Array.isArray(plannedRouteGeoJson.coordinates) &&
        plannedRouteGeoJson.coordinates.length >= 2;
      var features = hasRoute
        ? [
            {
              type: 'Feature',
              properties: {},
              geometry: plannedRouteGeoJson
            }
          ]
        : [];
      map.getSource('planned-route-source').setData({
        type: 'FeatureCollection',
        features: features
      });
      if (map.getLayer('planned-route-layer')) {
        map.setLayoutProperty(
          'planned-route-layer',
          'visibility',
          hasRoute ? 'visible' : 'none'
        );
      }
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'PLANNED_ROUTE_RENDERED',
          hasRoute: hasRoute,
          coordinatesCount: hasRoute ? plannedRouteGeoJson.coordinates.length : 0
        }));
      }
    }

    function renderRoutes() {
      if (!mapLoaded || !map.getSource('mission-routes')) return;
      var features = (allRoutes || []).map(function (r) {
        return {
          type: 'Feature',
          properties: { id: r.id },
          geometry: r.geoJson
        };
      });
      map.getSource('mission-routes').setData({
        type: 'FeatureCollection',
        features: features
      });
    }

    function renderMarkers() {
      responderMarkers.forEach(function (m) { m.remove(); });
      responderMarkers = [];
      incidentMarkers.forEach(function (m) { m.remove(); });
      incidentMarkers = [];

      if (currentFilter === 'ALL' || currentFilter === 'RESPONDERS') {
        allResponders.forEach(function (r) {
          if (isSelfResponder && selfUserId && r.id === selfUserId) {
            return;
          }
          var isAssigned = r.kind === 'ASSIGNED';
          var color = isAssigned ? COLORS.assigned : COLORS.responder;
          var badge = isAssigned ? ('Secouriste affecté · ' + (r.status || 'ACTIF')) : 'Secouriste disponible';
          var popup = new mapboxgl.Popup({ offset: 22, closeButton: false })
            .setDOMContent(popupContent(color, badge, 'Secouriste #' + String(r.id).slice(0, 6), r.desc || '', null));

          var m = new mapboxgl.Marker(pinElement(isAssigned ? 'pin--assigned' : 'pin--responder', ICON_PERSON))
            .setLngLat([r.lon, r.lat])
            .setPopup(popup)
            .addTo(map);
          responderMarkers.push(m);
        });
      }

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
          pinElement(isSearching ? 'pin--searching' : 'pin--progress', ICON_SIREN)
        )
          .setLngLat([inc.lon, inc.lat])
          .setPopup(popup)
          .addTo(map);
        incidentMarkers.push(m);
      });
    }

    function renderDemoRoute() {
      if (!mapLoaded || !map.getSource('demo-route-source')) return;
      var hasDemoRoute =
        demoRouteGeoJson &&
        demoRouteGeoJson.type === 'LineString' &&
        Array.isArray(demoRouteGeoJson.coordinates) &&
        demoRouteGeoJson.coordinates.length >= 2;
      var features = hasDemoRoute
        ? [
            {
              type: 'Feature',
              properties: {},
              geometry: demoRouteGeoJson
            }
          ]
        : [];
      map.getSource('demo-route-source').setData({
        type: 'FeatureCollection',
        features: features
      });
      if (map.getLayer('demo-route-layer')) {
        map.setLayoutProperty(
          'demo-route-layer',
          'visibility',
          hasDemoRoute ? 'visible' : 'none'
        );
      }
    }

    window.setPlannedRoute = function (geoJson) {
      plannedRouteGeoJson = geoJson || null;
      renderPlannedRoute();
    };

    window.setDemoRoute = function (geoJson) {
      demoRouteGeoJson = geoJson || null;
      renderDemoRoute();
    };

    window.setData = function (newResponders, newIncidents, newRoutes) {
      allResponders = newResponders || [];
      allIncidents = newIncidents || [];
      allRoutes = newRoutes || [];
      renderMarkers();
      renderRoutes();
    };

    window.setFilter = function (filter) {
      currentFilter = filter;
      renderMarkers();
    };

    window.setUser = function (lon, lat) {
      userCoords = [lon, lat];
      userMarker.setLngLat(userCoords);
    };

    window.setSelfConfig = function (isResponderFlag, userIdValue) {
      var nextFlag = !!isResponderFlag;
      var nextUserId = userIdValue || null;
      var roleChanged = nextFlag !== isSelfResponder;
      var idChanged = nextUserId !== selfUserId;
      isSelfResponder = nextFlag;
      selfUserId = nextUserId;
      if (roleChanged) {
        userMarker.remove();
        userMarker = new mapboxgl.Marker(buildSelfElement()).setLngLat(userCoords).addTo(map);
      }
      if (roleChanged || idChanged) {
        renderMarkers();
      }
    };

    function renderZones() {
      if (!mapLoaded || !map.getSource('rescue-zones')) return;
      map.getSource('rescue-zones').setData(allZonesGeoJson || { type: 'FeatureCollection', features: [] });
      var vis = zonesVisible ? 'visible' : 'none';
      if (map.getLayer('rescue-zones')) {
        map.setLayoutProperty('rescue-zones', 'visibility', vis);
      }
      if (map.getLayer('rescue-zones-outline')) {
        map.setLayoutProperty('rescue-zones-outline', 'visibility', vis);
      }
    }

    function notifyDrawVertices() {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'DRAW_VERTICES_CHANGED',
          vertices: drawVertices
        }));
      }
    }

    function renderDrawPolygon() {
      drawMarkers.forEach(function (m) { m.remove(); });
      drawMarkers = [];

      if (isDrawingMode) {
        drawVertices.forEach(function (coord, idx) {
          var el = document.createElement('div');
          el.className = 'draw-vertex';
          el.style.background = drawColor;
          el.textContent = String(idx + 1);
          var marker = new mapboxgl.Marker({ element: el, draggable: true })
            .setLngLat(coord)
            .addTo(map);
          marker.on('dragend', function () {
            var pos = marker.getLngLat();
            drawVertices[idx] = [pos.lng, pos.lat];
            updateDrawSource();
            notifyDrawVertices();
          });
          drawMarkers.push(marker);
        });
      }

      updateDrawSource();
    }

    function updateDrawSource() {
      if (!mapLoaded || !map.getSource('zone-draw-source')) return;
      if (map.getLayer('zone-draw-fill')) {
        map.setPaintProperty('zone-draw-fill', 'fill-color', drawColor);
      }
      if (map.getLayer('zone-draw-line')) {
        map.setPaintProperty('zone-draw-line', 'line-color', drawColor);
      }
      var features = [];
      if (isDrawingMode && drawVertices.length >= 2) {
        if (drawVertices.length >= 3) {
          var ring = drawVertices.slice();
          ring.push(drawVertices[0]);
          features.push({
            type: 'Feature',
            properties: {},
            geometry: { type: 'Polygon', coordinates: [ring] }
          });
        } else {
          features.push({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: drawVertices }
          });
        }
      }
      map.getSource('zone-draw-source').setData({
        type: 'FeatureCollection',
        features: features
      });
    }

    window.setZonesData = function (geoJsonCollection, visible) {
      allZonesGeoJson = geoJsonCollection || { type: 'FeatureCollection', features: [] };
      zonesVisible = visible !== false;
      renderZones();
    };

    window.setDrawingMode = function (enabled, initialVertices, color) {
      isDrawingMode = !!enabled;
      drawColor = color || '${COLORS.signal}';
      if (isDrawingMode && Array.isArray(initialVertices)) {
        drawVertices = initialVertices.slice();
      } else if (!isDrawingMode) {
        drawVertices = [];
      }
      renderDrawPolygon();
    };

    window.undoDrawVertex = function () {
      if (!isDrawingMode || drawVertices.length === 0) return;
      drawVertices.pop();
      renderDrawPolygon();
      notifyDrawVertices();
    };

    window.clearDrawVertices = function () {
      if (!isDrawingMode) return;
      drawVertices = [];
      renderDrawPolygon();
      notifyDrawVertices();
    };

    window.focusZoneBounds = function (bounds) {
      if (!mapLoaded || !bounds) return;
      map.fitBounds(bounds, { padding: 56, maxZoom: 15, duration: 700 });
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
  const navigation = useNavigation<any>();
  const dispatch = useAppDispatch();
  const webViewRef = useRef<any>(null);
  const hasCenteredOnUser = useRef(false);
  const isFetchingRef = useRef(false);
  const lastSyncedAtRef = useRef(0);
  const wsConnectedRef = useRef(false);

  const { deviceCoords, fetchCurrentPosition, startTracking } = useLocation();
  const demoState = useAppSelector((state) => state.demo);
  const isDemoMode = demoState.mode === 'DEMO';
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const deviceCoordsRef = useRef(deviceCoords);
  useEffect(() => {
    deviceCoordsRef.current = deviceCoords;
  }, [deviceCoords]);
  const hasTriedAutoLocateRef = useRef(false);
  const user = useAppSelector((state) => state.auth.user);
  const userRolesRef = useRef<string[]>(user?.roles ?? []);
  useEffect(() => {
    userRolesRef.current = user?.roles ?? [];
  }, [user?.roles]);
  const isAdmin =
    (user?.roles?.some((r) => r.toUpperCase() === 'ADMIN')) ?? false;
  const isResponder =
    (user?.roles?.some((r) => r.toUpperCase() === 'RESPONDER')) ?? false;
  const isResponderOrAdmin = isAdmin || isResponder;
  const canViewZones = isAdmin || isResponder;

  const rescueZones = useAppSelector((state) => state.rescueZones.zones);
  const zoneDraft = useAppSelector((state) => state.rescueZones.zoneDraft);
  const focusedZoneId = useAppSelector((state) => state.rescueZones.focusedZoneId);
  const { deactivateZone, activateZone } = useRescueZones();
  const {
    activeMission,
    plannedRoute,
    isCalculatingRoute,
    routeError,
    remainingDistanceMeters,
    remainingDurationSeconds,
    nextStep,
    recalculateRoute,
  } = usePlannedRoute();
  const isDrawingMode = isAdmin && Boolean(zoneDraft?.isPickingOnMap);

  const [responders, setResponders] = useState<MapResponderMarker[]>([]);
  const [unavailableResponderCount, setUnavailableResponderCount] = useState(0);
  const [incidents, setIncidents] = useState<IncidentResponse[]>([]);
  const [routes, setRoutes] = useState<MapRouteLine[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<IncidentResponse | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedZone, setSelectedZone] = useState<RescueZoneResponse | null>(null);
  const [isZoneDetailOpen, setIsZoneDetailOpen] = useState(false);
  const [showZones, setShowZones] = useState(true);
  const [drawVertices, setDrawVertices] = useState<[number, number][]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterType>('ALL');
  const [isForeground, setIsForeground] = useState(AppState.currentState === 'active');
  const isFocused = useIsFocused();
  const prevFocusedRef = useRef(isFocused);

  const loadMapData = useCallback(
    async (silent = false) => {
      if (isFetchingRef.current) {
        console.debug('[MapScreen] loadMapData skipped (fetch already in progress)', { silent });
        return;
      }
      if (silent && Date.now() - lastSyncedAtRef.current < 2_500) {
        console.debug('[MapScreen] loadMapData skipped (throttled)');
        return;
      }
      isFetchingRef.current = true;
      if (!silent) setIsLoading(true);

      const startedAt = Date.now();
      const failedSteps: string[] = [];
      const currentCoords = deviceCoordsRef.current;
      const lat = currentCoords?.latitude ?? 48.8566;
      const lon = currentCoords?.longitude ?? 2.3522;
      const hasDeviceCoords = Boolean(currentCoords);
      const userRoles = userRolesRef.current;

      try {
        // 1. Load authorized incidents
        let unresolvedIncidents: IncidentResponse[] = [];
        try {
          const activeInc = isResponderOrAdmin
            ? await IncidentApis.getNearbyIncidents(lat, lon, 25)
            : await IncidentApis.getMyIncidents();

          unresolvedIncidents = activeInc.filter(
            (i) => i.status === 'SEARCHING' || i.status === 'IN_PROGRESS'
          );
          setIncidents(unresolvedIncidents);

          if (isResponder) {
            IncidentApis.getMyInterventions()
              .then((interventions) => {
                dispatch(setMyInterventions(interventions));
              })
              .catch(() => {
                // Non-fatal: nearbyIncidents remains synced
              });
          }
        } catch (err) {
          const step = isResponderOrAdmin
            ? 'incidents.getNearbyIncidents'
            : 'incidents.getMyIncidents';
          failedSteps.push(step);
          logMapError(step, err, {
            lat,
            lon,
            hasDeviceCoords,
            radiusKm: 25,
            isResponderOrAdmin,
            userRoles,
            silent,
          });
        }

        // 2. Load real responder positions (NEVER fabricate synthetic coordinates)
        const nextMarkers = new Map<string, MapResponderMarker>();
        const nextRoutes: MapRouteLine[] = [];
        const missingPositionIds: string[] = [];

        // 2a. Load available responders nearby (authorized for USER, RESPONDER, ADMIN)
        try {
          const resResp = await LocationApis.getNearbyResponders(lat, lon, {
            radiusKm: 10,
            progressive: false,
          });
          for (const r of resResp.responders || []) {
            if (typeof r.latitude === 'number' && typeof r.longitude === 'number') {
              nextMarkers.set(r.responderId, {
                id: r.responderId,
                lat: r.latitude,
                lon: r.longitude,
                distance: r.distanceMeters,
                kind: 'AVAILABLE',
              });
            } else {
              missingPositionIds.push(r.responderId);
            }
          }
        } catch (err) {
          const code =
            err && typeof err === 'object' ? (err as { code?: unknown }).code : null;
          if (code === 403) {
            console.debug('[MapScreen] Skipping nearby responders (403)', { userRoles });
          } else {
            failedSteps.push('locations.getNearbyResponders');
            logMapError('locations.getNearbyResponders', err, {
              lat,
              lon,
              hasDeviceCoords,
              radiusKm: 10,
              progressive: false,
              userRoles,
              silent,
            });
          }
        }

        // 2b. Load tracking snapshots for IN_PROGRESS incidents (assigned responders + LineString routes)
        const inProgressIncidents = unresolvedIncidents.filter(
          (i) => i.status === 'IN_PROGRESS'
        );
        await Promise.all(
          inProgressIncidents.map(async (inc) => {
            try {
              const snap = await IncidentApis.getIncidentTracking(inc.id);
              for (const rt of snap.responders || []) {
                if (rt.status === 'WITHDRAWN') continue;
                if (rt.routeGeoJson && rt.routeGeoJson.coordinates?.length >= 2) {
                  nextRoutes.push({
                    id: `${inc.id}:${rt.responderId}`,
                    geoJson: rt.routeGeoJson,
                  });
                }
                if (
                  rt.position &&
                  typeof rt.position.latitude === 'number' &&
                  typeof rt.position.longitude === 'number'
                ) {
                  nextMarkers.set(rt.responderId, {
                    id: rt.responderId,
                    lat: rt.position.latitude,
                    lon: rt.position.longitude,
                    distance: rt.distanceDirectMeters ?? undefined,
                    routeLengthMeters: rt.routeLengthMeters ?? undefined,
                    kind: 'ASSIGNED',
                    status: rt.status,
                    recordedAt: rt.position.recordedAt,
                  });
                } else {
                  missingPositionIds.push(`${inc.id}:${rt.responderId}`);
                }
              }
            } catch (err) {
              const code =
                err && typeof err === 'object' ? (err as { code?: unknown }).code : null;
              if (code === 403) {
                console.debug('[MapScreen] Skipping tracking for non-assigned incident', {
                  incidentId: inc.id,
                  incidentStatus: inc.status,
                });
                return;
              }
              const step = `incidents.getIncidentTracking(${inc.id})`;
              failedSteps.push(step);
              logMapError('incidents.getIncidentTracking', err, {
                incidentId: inc.id,
                incidentStatus: inc.status,
                isResponderOrAdmin,
                userRoles,
                silent,
              });
            }
          })
        );

        // 3. Load RescueZones for ADMIN / RESPONDER only (never expose to regular USER)
        if (canViewZones) {
          try {
            const loadedZones = await RescueZoneApis.getZones(
              isAdmin ? undefined : { active: true }
            );
            dispatch(setZones(loadedZones));
          } catch (err) {
            const code =
              err && typeof err === 'object' ? (err as { code?: unknown }).code : null;
            if (code !== 403) {
              failedSteps.push('rescueZones.getZones');
              logMapError('rescueZones.getZones', err, { isAdmin, isResponder, silent });
            }
          }
        }

        const hadError = failedSteps.length > 0;
        if (!hadError || nextMarkers.size > 0) {
          setResponders(Array.from(nextMarkers.values()));
          setRoutes(nextRoutes);
          setUnavailableResponderCount(missingPositionIds.length);
        }

        if (missingPositionIds.length > 0) {
          console.warn('[MapScreen] Responders missing coordinates', {
            count: missingPositionIds.length,
            responderIds: missingPositionIds,
          });
        }

        if (hadError) {
          console.warn('[MapScreen] loadMapData completed with errors', {
            timestamp: new Date().toISOString(),
            durationMs: Date.now() - startedAt,
            silent,
            wsConnected: wsConnectedRef.current,
            failedSteps,
            incidentsCount: unresolvedIncidents.length,
            respondersCount: nextMarkers.size,
            routesCount: nextRoutes.length,
          });
        } else {
          console.info('[MapScreen] loadMapData synced', {
            durationMs: Date.now() - startedAt,
            silent,
            wsConnected: wsConnectedRef.current,
            userRoles,
            hasDeviceCoords,
            lat: Number(lat.toFixed(5)),
            lon: Number(lon.toFixed(5)),
            incidentsCount: unresolvedIncidents.length,
            respondersCount: nextMarkers.size,
            routesCount: nextRoutes.length,
          });
        }
      } finally {
        isFetchingRef.current = false;
        lastSyncedAtRef.current = Date.now();
        if (!silent) setIsLoading(false);
      }
    },
    [isResponderOrAdmin, canViewZones, isAdmin, isResponder, dispatch]
  );

  // Track foreground/background AppState
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      const active = state === 'active';
      setIsForeground(active);
      if (!active) {
        wsConnectedRef.current = false;
        setWsConnected(false);
      }
    });
    return () => sub.remove();
  }, []);

  // Connect WebSocket when screen is active in foreground
  useEffect(() => {
    if (!isForeground) {
      RealtimeService.disconnect();
      return;
    }

    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        loadMapData(false);
      }
    });

    RealtimeService.connect({
      onConnected: () => {
        console.info('[MapScreen] WebSocket connected', {
          wsUrl: ENDPOINT.realtimeWsUrl,
        });
        wsConnectedRef.current = true;
        setWsConnected(true);
        // Resynchronize REST snapshot on connect/reconnect
        loadMapData(true);
      },
      onDisconnected: () => {
        console.warn('[MapScreen] WebSocket disconnected', {
          wsUrl: ENDPOINT.realtimeWsUrl,
          isForeground,
        });
        wsConnectedRef.current = false;
        setWsConnected(false);
      },
      onIncidentUpdated: () => {
        loadMapData(true);
      },
      onResponderLocationUpdated: (evt) => {
        if (evt.position) {
          const pos = evt.position;
          setResponders((prev) => {
            const idx = prev.findIndex((m) => m.id === evt.responderId);
            const updated: MapResponderMarker = {
              id: evt.responderId,
              lat: pos.latitude,
              lon: pos.longitude,
              distance: evt.distanceDirectMeters,
              routeLengthMeters: evt.routeLengthMeters,
              kind: 'ASSIGNED',
              status: evt.status,
              recordedAt: pos.recordedAt,
            };
            if (idx === -1) return [...prev, updated];
            const copy = [...prev];
            copy[idx] = updated;
            return copy;
          });
        }
        if (evt.routeGeoJson && evt.routeGeoJson.coordinates?.length >= 2) {
          const geoJson = evt.routeGeoJson;
          const routeId = `${evt.incidentId}:${evt.responderId}`;
          setRoutes((prev) => {
            const idx = prev.findIndex((r) => r.id === routeId);
            const nextItem = { id: routeId, geoJson };
            if (idx === -1) return [...prev, nextItem];
            const copy = [...prev];
            copy[idx] = nextItem;
            return copy;
          });
        }
      },
    });

    return () => {
      cancelled = true;
      RealtimeService.disconnect();
      wsConnectedRef.current = false;
      setWsConnected(false);
    };
  }, [isForeground, loadMapData]);

  // Keep WS subscriptions aligned with visible open incidents
  useEffect(() => {
    RealtimeService.setSubscriptions(incidents.map((i) => i.id));
  }, [incidents]);

  // Ensure GPS coordinates are fetched if missing when MapScreen becomes active
  useEffect(() => {
    if (!isForeground || !isFocused || deviceCoords || hasTriedAutoLocateRef.current) return;
    hasTriedAutoLocateRef.current = true;
    fetchCurrentPosition();
  }, [isForeground, isFocused, deviceCoords, fetchCurrentPosition]);

  // Refresh map data once real device coordinates arrive without restarting WebSocket
  const hadDeviceCoordsRef = useRef(Boolean(deviceCoords));
  useEffect(() => {
    if (deviceCoords && !hadDeviceCoordsRef.current) {
      hadDeviceCoordsRef.current = true;
      loadMapData(true);
    }
  }, [deviceCoords, loadMapData]);

  // Refresh when returning to the Map tab
  useEffect(() => {
    const becameFocused = isFocused && !prevFocusedRef.current;
    prevFocusedRef.current = isFocused;
    if (becameFocused && isForeground) {
      loadMapData(true);
    }
  }, [isFocused, isForeground, loadMapData]);

  // Refresh available responders & open incidents while screen is focused in foreground
  // (WebSocket only pushes assigned mission updates, not unassigned available responders)
  useEffect(() => {
    if (!isForeground || !isFocused) return;
    const interval = setInterval(() => {
      loadMapData(true);
    }, 30_000);
    return () => clearInterval(interval);
  }, [isForeground, isFocused, loadMapData]);

  const centerLat = deviceCoords?.latitude ?? 48.8566;
  const centerLon = deviceCoords?.longitude ?? 2.3522;

  const searchingCount = incidents.filter((i) => i.status === 'SEARCHING').length;
  const inProgressCount = incidents.filter((i) => i.status === 'IN_PROGRESS').length;
  const respondersCount = responders.length;
  const urgencesCount = searchingCount + inProgressCount;

  const mapboxToken = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim() ?? '';
  const hasMapboxToken = mapboxToken.startsWith('pk.');
  const mapHtml = useMemo(
    () => (hasMapboxToken ? buildMapHtml(mapboxToken, centerLat, centerLon, isResponder) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasMapboxToken, mapboxToken]
  );

  // Sync self marker style (black dot for regular user vs green person with distinct border for responder)
  useEffect(() => {
    if (!isMapReady || !webViewRef.current) return;
    const userIdJson = user?.id ? JSON.stringify(user.id) : 'null';
    webViewRef.current.injectJavaScript(`
      if (window.setSelfConfig) { window.setSelfConfig(${isResponder ? 'true' : 'false'}, ${userIdJson}); }
      true;
    `);
  }, [isMapReady, isResponder, user?.id]);

  // Update user marker independently so smooth simulated movement never resets popups/markers
  useEffect(() => {
    if (!isMapReady || !webViewRef.current) return;
    webViewRef.current.injectJavaScript(`
      if (window.setUser) { window.setUser(${centerLon}, ${centerLat}); }
      true;
    `);
  }, [isMapReady, centerLat, centerLon]);

  // Push real positions & GeoJSON routes to WebView incrementally
  useEffect(() => {
    if (!isMapReady || !webViewRef.current) return;

    const resJson = JSON.stringify(
      responders.map((r) => {
        const parts: string[] = [];
        if (typeof r.distance === 'number') {
          parts.push(`Distance directe : ${formatDistance(r.distance)}`);
        }
        if (typeof r.routeLengthMeters === 'number' && r.routeLengthMeters > 0) {
          parts.push(`Parcours effectué : ${formatDistance(r.routeLengthMeters)}`);
        }
        if (r.recordedAt) {
          parts.push(`Maj ${formatAge(r.recordedAt)}`);
        }
        return {
          id: r.id,
          lat: r.lat,
          lon: r.lon,
          kind: r.kind,
          status: r.status,
          desc: parts.join(' · '),
        };
      })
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

    const routesJson = JSON.stringify(routes);

    webViewRef.current.injectJavaScript(`
      if (window.setFilter) { window.setFilter('${activeFilter}'); }
      if (window.setData) { window.setData(${resJson}, ${incJson}, ${routesJson}); }
      true;
    `);
  }, [isMapReady, responders, incidents, routes, activeFilter]);

  // Push DEMO simulation itinerary to dedicated 'demo-route-source' & 'demo-route-layer'
  useEffect(() => {
    if (!isMapReady || !webViewRef.current) return;
    const demoGeom = isDemoMode ? DemoMovementSimulator.getRouteGeometry() : null;
    const demoRouteJson = demoGeom ? JSON.stringify(demoGeom) : 'null';
    webViewRef.current.injectJavaScript(`
      if (window.setDemoRoute) { window.setDemoRoute(${demoRouteJson}); }
      true;
    `);
  }, [
    isMapReady,
    isDemoMode,
    demoState.routeCoordinatesCount,
    demoState.simulationStatus,
  ]);

  // Push planned driving route GeoJSON to dedicated 'planned-route-source' & 'planned-route-layer'
  useEffect(() => {
    if (!isMapReady || !webViewRef.current) return;
    if (plannedRoute?.geometry) {
      console.info('[MapScreen] Pushing plannedRoute to WebView', {
        incidentId: plannedRoute.incidentId,
        coordinatesCount: plannedRoute.geometry.coordinates.length,
        distanceMeters: Math.round(plannedRoute.distanceMeters),
        durationSeconds: Math.round(plannedRoute.durationSeconds),
      });
    } else {
      console.debug('[MapScreen] Clearing plannedRoute from WebView');
    }
    const routeJson = plannedRoute?.geometry
      ? JSON.stringify(plannedRoute.geometry)
      : 'null';
    webViewRef.current.injectJavaScript(`
      if (window.setPlannedRoute) { window.setPlannedRoute(${routeJson}); }
      true;
    `);
  }, [isMapReady, plannedRoute]);

  // Push RescueZones GeoJSON to dedicated 'rescue-zones' Mapbox source & layer
  useEffect(() => {
    if (!isMapReady || !webViewRef.current) return;

    const visibleZones = canViewZones
      ? rescueZones.filter((z) => isAdmin || z.active)
      : [];

    const featureCollection = {
      type: 'FeatureCollection',
      features: visibleZones
        .filter((z) => z.geometry && z.geometry.type === 'Polygon')
        .map((z) => ({
          type: 'Feature',
          id: z.id,
          properties: {
            id: z.id,
            name: z.name,
            riskLevel: z.riskLevel,
            active: z.active,
          },
          geometry: z.geometry,
        })),
    };

    const jsonStr = JSON.stringify(featureCollection);
    const shouldShow = canViewZones && showZones;

    webViewRef.current.injectJavaScript(`
      if (window.setZonesData) { window.setZonesData(${jsonStr}, ${shouldShow}); }
      true;
    `);
  }, [isMapReady, canViewZones, isAdmin, rescueZones, showZones]);

  // Sync admin interactive polygon drawing mode with Mapbox WebView
  useEffect(() => {
    if (!isMapReady || !webViewRef.current) return;
    let cancelled = false;

    if (isDrawingMode && zoneDraft) {
      const initialVerts = extractExteriorVertices(zoneDraft.geometry);
      const drawColor =
        RISK_LEVEL_META[zoneDraft.riskLevel]?.color ?? COLORS.signal;
      const vertsJson = JSON.stringify(initialVerts);

      Promise.resolve().then(() => {
        if (!cancelled) {
          setDrawVertices(initialVerts);
        }
      });

      webViewRef.current.injectJavaScript(`
        if (window.setDrawingMode) { window.setDrawingMode(true, ${vertsJson}, '${drawColor}'); }
        true;
      `);

      const bounds = getPolygonBounds(zoneDraft.geometry);
      if (bounds) {
        webViewRef.current.injectJavaScript(`
          if (window.focusZoneBounds) { window.focusZoneBounds(${JSON.stringify(bounds)}); }
          true;
        `);
      }
    } else {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setDrawVertices([]);
        }
      });
      webViewRef.current.injectJavaScript(`
        if (window.setDrawingMode) { window.setDrawingMode(false, [], '${COLORS.signal}'); }
        true;
      `);
    }

    return () => {
      cancelled = true;
    };
  }, [isMapReady, isDrawingMode, zoneDraft]);

  // Focus camera on a zone selected from Admin RescueZonesManagementScreen
  useEffect(() => {
    if (!isMapReady || !focusedZoneId || !webViewRef.current) return;
    const targetZone = rescueZones.find((z) => z.id === focusedZoneId);
    if (!targetZone) return;
    let cancelled = false;
    const bounds = getPolygonBounds(targetZone.geometry);
    if (bounds) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setShowZones(true);
        }
      });
      webViewRef.current.injectJavaScript(`
        if (window.focusZoneBounds) { window.focusZoneBounds(${JSON.stringify(bounds)}); }
        true;
      `);
    }
    dispatch(setFocusedZoneId(null));
    return () => {
      cancelled = true;
    };
  }, [isMapReady, focusedZoneId, rescueZones, dispatch]);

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

  const handleRecenter = async () => {
    const coords = await fetchCurrentPosition();
    if (coords && webViewRef.current) {
      webViewRef.current.injectJavaScript(`
        if (window.map) {
          window.map.flyTo({ center: [${coords.longitude}, ${coords.latitude}], zoom: 14 });
        }
        true;
      `);
    }
  };

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'INCIDENT_CLICK') {
        const found = incidents.find((i) => i.id === data.incidentId);
        if (found) {
          setSelectedIncident(found);
          setIsDetailOpen(true);
        }
      } else if (data.type === 'ZONE_CLICK' && canViewZones) {
        const foundZone = rescueZones.find((z) => z.id === data.zoneId);
        if (foundZone) {
          setSelectedZone(foundZone);
          setIsZoneDetailOpen(true);
        }
      } else if (data.type === 'DRAW_VERTICES_CHANGED' && Array.isArray(data.vertices)) {
        setDrawVertices(data.vertices);
      } else if (data.type === 'PLANNED_ROUTE_RENDERED') {
        console.info('[MapScreen] WebView planned-route-layer updated', {
          hasRoute: Boolean(data.hasRoute),
          coordinatesCount: Number(data.coordinatesCount ?? 0),
        });
      }
    } catch {
      // ignore non-json messages
    }
  };

  const handleUndoVertex = () => {
    webViewRef.current?.injectJavaScript(`
      if (window.undoDrawVertex) { window.undoDrawVertex(); }
      true;
    `);
  };

  const handleClearVertices = () => {
    webViewRef.current?.injectJavaScript(`
      if (window.clearDrawVertices) { window.clearDrawVertices(); }
      true;
    `);
  };

  const handleCancelDrawing = () => {
    dispatch(cancelMapPolygonPicker());
    navigation.navigate(APP_ROUTES.main.admin, {
      screen: APP_ROUTES.admin.zones,
    });
  };

  const handleConfirmDrawing = () => {
    if (drawVertices.length < 3) {
      ToastService.error('Placez au moins 3 marqueurs pour fermer le polygone.');
      return;
    }
    const polygon = buildClosedGeoJsonPolygon(drawVertices);
    dispatch(confirmMapPolygonPicker(polygon));
    navigation.navigate(APP_ROUTES.main.admin, {
      screen: APP_ROUTES.admin.zones,
    });
  };

  const activeZonesCount = useMemo(
    () => rescueZones.filter((z) => isAdmin || z.active).length,
    [rescueZones, isAdmin]
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Carte</Text>
          <Text style={styles.subtitle}>
            {respondersCount} secouriste{respondersCount > 1 ? 's' : ''} · {urgencesCount} urgence
            {urgencesCount > 1 ? 's' : ''}
            {wsConnected ? ' · Live' : ''}
          </Text>
        </View>

        <View style={styles.headerActions}>
          {isDemoMode ? (
            <TouchableOpacity
              style={styles.moveBtn}
              onPress={() => setIsMoveModalOpen(true)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Move"
            >
              <Ionicons name="navigate" size={16} color={COLORS.signal} />
              <Text style={styles.moveBtnText}>Move</Text>
            </TouchableOpacity>
          ) : null}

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
      </View>

      <View style={styles.sheet}>
        {unavailableResponderCount > 0 && !isDrawingMode && (
          <View style={styles.statusBanner}>
            <Text style={styles.statusBannerText}>
              {`${unavailableResponderCount} secouriste(s) : position indisponible.`}
            </Text>
          </View>
        )}

        {isDrawingMode && zoneDraft ? (
          <View style={styles.drawBanner}>
            <View style={styles.drawBannerTop}>
              <View style={styles.drawTitleWrap}>
                <Text style={styles.drawBannerTitle} numberOfLines={1}>
                  Délimiter : {zoneDraft.name || 'Nouvelle zone'}
                </Text>
                <Text style={styles.drawBannerSub}>
                  Touchez la carte pour placer les marqueurs ({drawVertices.length} point
                  {drawVertices.length > 1 ? 's' : ''} · min. 3)
                </Text>
              </View>
              <View
                style={[
                  styles.drawRiskPill,
                  {
                    backgroundColor:
                      RISK_LEVEL_META[zoneDraft.riskLevel]?.softBg ?? '#F3F4F6',
                  },
                ]}
              >
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor:
                        RISK_LEVEL_META[zoneDraft.riskLevel]?.color ?? COLORS.signal,
                      marginRight: 5,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.drawRiskText,
                    {
                      color:
                        RISK_LEVEL_META[zoneDraft.riskLevel]?.color ?? COLORS.ink,
                    },
                  ]}
                >
                  {RISK_LEVEL_META[zoneDraft.riskLevel]?.label}
                </Text>
              </View>
            </View>
          </View>
        ) : (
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
            {canViewZones ? (
              <FilterChip
                label={`Zones (${activeZonesCount})`}
                dotColor={showZones ? COLORS.signal : COLORS.muted}
                active={showZones}
                onPress={() => setShowZones((prev) => !prev)}
              />
            ) : null}
          </ScrollView>
        )}

        <View style={styles.mapContainer}>
          {hasMapboxToken ? (
            <RNCWebView
              ref={webViewRef}
              originWhitelist={['*']}
              source={{ html: mapHtml }}
              onMessage={handleMessage}
              onLoadEnd={() => setIsMapReady(true)}
              onError={(syntheticEvent: any) =>
                console.error('[MapScreen] WebView error', syntheticEvent?.nativeEvent)
              }
              onHttpError={(syntheticEvent: any) =>
                console.error('[MapScreen] WebView HTTP error', syntheticEvent?.nativeEvent)
              }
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

          {/* Barre de contrôle du tracé de polygone (ADMIN) */}
          {hasMapboxToken && isDrawingMode && (
            <View style={styles.drawControlsBar}>
              <TouchableOpacity
                style={styles.drawSecondaryBtn}
                onPress={handleCancelDrawing}
                activeOpacity={0.75}
              >
                <Text style={styles.drawSecondaryText}>Annuler</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.drawIconBtn,
                  drawVertices.length === 0 && styles.drawBtnDisabled,
                ]}
                onPress={handleUndoVertex}
                disabled={drawVertices.length === 0}
                accessibilityLabel="Annuler le dernier point"
              >
                <Ionicons name="arrow-undo-outline" size={18} color={COLORS.ink} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.drawIconBtn,
                  drawVertices.length === 0 && styles.drawBtnDisabled,
                ]}
                onPress={handleClearVertices}
                disabled={drawVertices.length === 0}
                accessibilityLabel="Effacer les points"
              >
                <Ionicons name="trash-outline" size={18} color={COLORS.signal} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.drawConfirmBtn,
                  drawVertices.length < 3 && styles.drawBtnDisabled,
                ]}
                onPress={handleConfirmDrawing}
                disabled={drawVertices.length < 3}
                activeOpacity={0.85}
              >
                <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                <Text style={styles.drawConfirmText}>Confirmer</Text>
              </TouchableOpacity>
            </View>
          )}

          {hasMapboxToken && !isDrawingMode && isResponder && activeMission && (
            <View style={styles.missionHud}>
              <View style={styles.missionHudTop}>
                <View style={styles.missionHudTitleRow}>
                  <View style={styles.missionHudDot} />
                  <Text style={styles.missionHudTitle} numberOfLines={1}>
                    Mission #{activeMission.id.slice(0, 8)}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.missionHudRecalcBtn}
                  onPress={() => {
                    void recalculateRoute();
                  }}
                  disabled={isCalculatingRoute}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Recalculer l'itinéraire"
                >
                  {isCalculatingRoute ? (
                    <ActivityIndicator size="small" color={COLORS.inProgress} />
                  ) : (
                    <>
                      <Ionicons name="refresh" size={14} color={COLORS.inProgress} />
                      <Text style={styles.missionHudRecalcText}>Recalculer</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              {isCalculatingRoute && !plannedRoute ? (
                <Text style={styles.missionHudSub}>
                  Calcul de l&apos;itinéraire routier…
                </Text>
              ) : routeError ? (
                <Text style={styles.missionHudError} numberOfLines={2}>
                  {routeError}
                </Text>
              ) : plannedRoute ? (
                <>
                  <View style={styles.missionHudMetricsRow}>
                    <Text style={styles.missionHudMetrics}>
                      {formatRouteDistance(
                        remainingDistanceMeters ?? plannedRoute.distanceMeters
                      )}
                      {' · '}
                      {formatRouteDuration(
                        remainingDurationSeconds ?? plannedRoute.durationSeconds
                      )}
                    </Text>
                  </View>
                  {nextStep?.instruction ? (
                    <Text style={styles.missionHudInstruction} numberOfLines={2}>
                      {nextStep.instruction}
                    </Text>
                  ) : null}
                  <View style={styles.missionHudLegend}>
                    <View style={styles.missionHudLegendItem}>
                      <View
                        style={[
                          styles.missionHudLineSwatch,
                          { backgroundColor: COLORS.inProgress },
                        ]}
                      />
                      <Text style={styles.missionHudLegendText}>Itinéraire prévu</Text>
                    </View>
                    <View style={styles.missionHudLegendItem}>
                      <View
                        style={[
                          styles.missionHudLineSwatch,
                          { backgroundColor: COLORS.assigned },
                        ]}
                      />
                      <Text style={styles.missionHudLegendText}>Parcours réel</Text>
                    </View>
                  </View>
                </>
              ) : null}
            </View>
          )}

          {hasMapboxToken &&
            !isDrawingMode &&
            isDemoMode &&
            (demoState.simulationStatus === 'RUNNING' ||
              demoState.simulationStatus === 'PAUSED' ||
              demoState.simulationStatus === 'COMPLETED') && (
              <View style={styles.demoHud}>
                <View style={styles.demoHudInfo}>
                  <View
                    style={[
                      styles.demoHudDot,
                      {
                        backgroundColor:
                          demoState.simulationStatus === 'RUNNING'
                            ? COLORS.responder
                            : demoState.simulationStatus === 'PAUSED'
                              ? COLORS.searching
                              : COLORS.inProgress,
                      },
                    ]}
                  />
                  <View style={styles.demoHudTextWrap}>
                    <Text style={styles.demoHudTitle} numberOfLines={1}>
                      {demoState.simulationStatus === 'RUNNING'
                        ? `DEMO · ${demoState.speedKmh} km/h`
                        : demoState.simulationStatus === 'PAUSED'
                          ? 'DEMO en pause'
                          : 'Destination atteinte'}
                    </Text>
                    <Text style={styles.demoHudSub} numberOfLines={1}>
                      {formatRouteDistance(demoState.traveledDistanceMeters)} /{' '}
                      {formatRouteDistance(demoState.totalDistanceMeters)}
                    </Text>
                  </View>
                </View>

                <View style={styles.demoHudActions}>
                  {demoState.simulationStatus === 'RUNNING' ? (
                    <TouchableOpacity
                      style={styles.demoHudBtn}
                      onPress={() => DemoMovementSimulator.pause()}
                      accessibilityLabel="Mettre en pause"
                    >
                      <Ionicons name="pause" size={16} color={COLORS.ink} />
                    </TouchableOpacity>
                  ) : demoState.simulationStatus === 'PAUSED' ? (
                    <TouchableOpacity
                      style={[styles.demoHudBtn, styles.demoHudBtnPrimary]}
                      onPress={async () => {
                        await startTracking(demoState.emitIntervalMs);
                        DemoMovementSimulator.resume();
                      }}
                      accessibilityLabel="Reprendre"
                    >
                      <Ionicons name="play" size={16} color="#FFFFFF" />
                    </TouchableOpacity>
                  ) : null}

                  {demoState.simulationStatus !== 'COMPLETED' ? (
                    <TouchableOpacity
                      style={styles.demoHudBtn}
                      onPress={() => DemoMovementSimulator.stop()}
                      accessibilityLabel="Arrêter"
                    >
                      <Ionicons name="stop" size={16} color={COLORS.signal} />
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity
                    style={styles.demoHudBtn}
                    onPress={() => setIsMoveModalOpen(true)}
                    accessibilityLabel="Configurer Move"
                  >
                    <Ionicons name="options-outline" size={16} color={COLORS.ink} />
                  </TouchableOpacity>
                </View>
              </View>
            )}

          {hasMapboxToken && !isDrawingMode && (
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

      <IncidentDetailModal
        visible={isDetailOpen}
        incident={selectedIncident}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedIncident(null);
          loadMapData(true);
        }}
      />

      {canViewZones ? (
        <RescueZoneDetailModal
          visible={isZoneDetailOpen}
          zone={selectedZone}
          isAdmin={isAdmin}
          onClose={() => {
            setIsZoneDetailOpen(false);
            setSelectedZone(null);
          }}
          onSelectIncident={(inc) => {
            setIsZoneDetailOpen(false);
            setSelectedIncident(inc);
            setIsDetailOpen(true);
          }}
          onEditZone={
            isAdmin
              ? (zone) => {
                  setIsZoneDetailOpen(false);
                  navigation.navigate(APP_ROUTES.main.admin, {
                    screen: APP_ROUTES.admin.zones,
                    params: { editZoneId: zone.id },
                  });
                }
              : undefined
          }
          onToggleActiveZone={
            isAdmin
              ? async (zone) => {
                  const updated = zone.active
                    ? await deactivateZone(zone.id)
                    : await activateZone(zone.id);
                  if (updated) {
                    setSelectedZone(updated);
                  }
                }
              : undefined
          }
        />
      ) : null}
      {isDemoMode ? (
        <DemoMoveConfigModal
          visible={isMoveModalOpen}
          onClose={() => setIsMoveModalOpen(false)}
        />
      ) : null}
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
    justifyContent: 'space-between',
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  moveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
  },
  moveBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.signal,
  },
  demoHud: {
    position: 'absolute',
    top: 12,
    left: 14,
    right: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    shadowColor: '#16181D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 4,
  },
  demoHudInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  demoHudDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  demoHudTextWrap: {
    flex: 1,
  },
  demoHudTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink,
  },
  demoHudSub: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },
  demoHudActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  demoHudBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoHudBtnPrimary: {
    backgroundColor: COLORS.responder,
  },
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#FFFBEB',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    gap: 12,
  },
  statusBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
  },
  filterScroll: {
    flexGrow: 0,
  },
  filterContent: {
    paddingHorizontal: 24,
    paddingTop: 16,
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
  drawBanner: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#FFF7ED',
    borderBottomWidth: 1,
    borderBottomColor: '#FED7AA',
  },
  drawBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  drawTitleWrap: {
    flex: 1,
  },
  drawBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  drawBannerSub: {
    marginTop: 2,
    fontSize: 12,
    color: COLORS.muted,
  },
  drawRiskPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  drawRiskText: {
    fontSize: 12,
    fontWeight: '700',
  },
  drawControlsBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 18,
    shadowColor: '#16181D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 5,
  },
  drawSecondaryBtn: {
    paddingHorizontal: 14,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawSecondaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  drawIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawConfirmBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.signal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  drawConfirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  drawBtnDisabled: {
    opacity: 0.45,
  },
  missionHud: {
    position: 'absolute',
    left: 14,
    right: 80,
    bottom: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#16181D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 5,
    gap: 5,
  },
  missionHudTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  missionHudTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  missionHudDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.inProgress,
  },
  missionHudTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink,
    flexShrink: 1,
  },
  missionHudRecalcBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
  },
  missionHudRecalcText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inProgress,
  },
  missionHudMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  missionHudMetrics: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  missionHudInstruction: {
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.muted,
    fontWeight: '500',
  },
  missionHudSub: {
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '500',
  },
  missionHudError: {
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.signal,
    fontWeight: '600',
  },
  missionHudLegend: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  missionHudLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  missionHudLineSwatch: {
    width: 14,
    height: 3.5,
    borderRadius: 2,
  },
  missionHudLegendText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },
});
