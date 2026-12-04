import {
  DirectionsResult,
  DirectionsStep,
  GeoJsonLineString,
  LatLonCoordinate,
  MapboxDirectionsApiResponse,
} from '../models/DirectionsModels';

const MAPBOX_DIRECTIONS_BASE_URL =
  'https://api.mapbox.com/directions/v5/mapbox/driving';

const isValidCoordinate = (coord: LatLonCoordinate): boolean =>
  Number.isFinite(coord.latitude) &&
  Number.isFinite(coord.longitude) &&
  coord.latitude >= -90 &&
  coord.latitude <= 90 &&
  coord.longitude >= -180 &&
  coord.longitude <= 180;

const toLngLatPair = (coord: number[]): [number, number] | null => {
  if (!Array.isArray(coord) || coord.length < 2) return null;
  const lng = Number(coord[0]);
  const lat = Number(coord[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return [lng, lat];
};

const normalizeLineString = (
  raw?: { type?: string; coordinates?: number[][] }
): GeoJsonLineString | null => {
  if (!raw || raw.type !== 'LineString' || !Array.isArray(raw.coordinates)) {
    return null;
  }
  const coords: [number, number][] = [];
  for (const pt of raw.coordinates) {
    const pair = toLngLatPair(pt);
    if (pair) coords.push(pair);
  }
  if (coords.length < 2) {
    return null;
  }
  return {
    type: 'LineString',
    coordinates: coords,
  };
};

class MapboxDirectionsService {
  private getPublicAccessToken(): string {
    const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim() ?? '';
    if (!token) {
      throw new Error(
        'Token Mapbox manquant. Définissez EXPO_PUBLIC_MAPBOX_TOKEN dans .env.'
      );
    }
    if (token.startsWith('sk.')) {
      throw new Error(
        'Token secret Mapbox (sk.) interdit côté frontend. Utilisez un token public (pk.).'
      );
    }
    if (!token.startsWith('pk.')) {
      throw new Error('Format de token Mapbox public (pk.) invalide.');
    }
    return token;
  }

  /**
   * Calls Mapbox Directions API v5 (driving profile) in longitude,latitude order.
   */
  async getRoute(
    origin: LatLonCoordinate,
    destination: LatLonCoordinate,
    signal?: AbortSignal
  ): Promise<DirectionsResult> {
    return this.getRouteWithWaypoints([origin, destination], signal);
  }

  /**
   * Calls Mapbox Directions API v5 (driving profile) for 2 to 25 ordered waypoints.
   */
  async getRouteWithWaypoints(
    waypoints: LatLonCoordinate[],
    signal?: AbortSignal
  ): Promise<DirectionsResult> {
    if (!Array.isArray(waypoints) || waypoints.length < 2) {
      throw new Error("Sélectionnez au moins un point de départ et une destination.");
    }
    if (waypoints.length > 25) {
      throw new Error("Mapbox Directions accepte au maximum 25 points par itinéraire.");
    }
    if (waypoints.some((wp) => !isValidCoordinate(wp))) {
      throw new Error('Coordonnées GPS invalides dans l’itinéraire.');
    }

    const token = this.getPublicAccessToken();
    const coordinatesParam = waypoints
      .map((wp) => `${wp.longitude},${wp.latitude}`)
      .join(';');
    const query = new URLSearchParams({
      alternatives: 'false',
      geometries: 'geojson',
      overview: 'full',
      steps: 'true',
      language: 'fr',
      access_token: token,
    });

    const url = `${MAPBOX_DIRECTIONS_BASE_URL}/${coordinatesParam}?${query.toString()}`;
    const startedAt = Date.now();
    const origin = waypoints[0];
    const destination = waypoints[waypoints.length - 1];

    console.info('[MapboxDirections] Requesting driving route', {
      waypointsCount: waypoints.length,
      origin: {
        lat: Number(origin.latitude.toFixed(5)),
        lon: Number(origin.longitude.toFixed(5)),
      },
      destination: {
        lat: Number(destination.latitude.toFixed(5)),
        lon: Number(destination.longitude.toFixed(5)),
      },
    });

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal,
      });
    } catch (networkErr: unknown) {
      const isAborted =
        networkErr instanceof Error && networkErr.name === 'AbortError';
      if (isAborted) {
        console.debug('[MapboxDirections] Request aborted', {
          durationMs: Date.now() - startedAt,
        });
      } else {
        console.error('[MapboxDirections] Network/fetch error', {
          durationMs: Date.now() - startedAt,
          error:
            networkErr instanceof Error ? networkErr.message : String(networkErr),
        });
      }
      throw networkErr;
    }

    let payload: MapboxDirectionsApiResponse | null = null;
    try {
      payload = (await response.json()) as MapboxDirectionsApiResponse;
    } catch (parseErr: unknown) {
      console.warn('[MapboxDirections] Failed to parse JSON response', {
        status: response.status,
        error: parseErr instanceof Error ? parseErr.message : String(parseErr),
      });
      payload = null;
    }

    if (!response.ok) {
      const apiMessage = payload?.message?.trim();
      console.error('[MapboxDirections] HTTP error from Mapbox API', {
        status: response.status,
        durationMs: Date.now() - startedAt,
        code: payload?.code ?? null,
        message: apiMessage ?? null,
      });
      throw new Error(
        apiMessage
          ? `Erreur Mapbox Directions (${response.status}) : ${apiMessage}`
          : `Erreur HTTP ${response.status} lors du calcul d'itinéraire.`
      );
    }

    if (!payload || payload.code !== 'Ok') {
      const reason = payload?.message?.trim() || payload?.code || 'Aucun itinéraire trouvé';
      console.warn('[MapboxDirections] API returned non-Ok status', {
        durationMs: Date.now() - startedAt,
        code: payload?.code ?? null,
        message: payload?.message ?? null,
      });
      throw new Error(`Calcul d'itinéraire indisponible : ${reason}.`);
    }

    const primaryRoute = payload.routes?.[0];
    if (!primaryRoute) {
      console.warn('[MapboxDirections] No route returned by Mapbox', {
        durationMs: Date.now() - startedAt,
      });
      throw new Error('Aucun itinéraire routier disponible pour cette destination.');
    }

    const geometry = normalizeLineString(primaryRoute.geometry);
    if (!geometry) {
      console.error('[MapboxDirections] Invalid LineString geometry received', {
        durationMs: Date.now() - startedAt,
        geometryType: primaryRoute.geometry?.type ?? null,
      });
      throw new Error("Géométrie d'itinéraire invalide reçue de Mapbox.");
    }

    const steps: DirectionsStep[] = [];
    for (const leg of primaryRoute.legs ?? []) {
      for (const rawStep of leg.steps ?? []) {
        const maneuverLoc = rawStep.maneuver?.location
          ? toLngLatPair(rawStep.maneuver.location)
          : null;
        const instruction =
          rawStep.maneuver?.instruction?.trim() ||
          (rawStep.name ? `Continuer sur ${rawStep.name}` : 'Continuer sur l’itinéraire');

        steps.push({
          distanceMeters: Number.isFinite(rawStep.distance) ? rawStep.distance : 0,
          durationSeconds: Number.isFinite(rawStep.duration) ? rawStep.duration : 0,
          name: rawStep.name ?? '',
          instruction,
          geometry: normalizeLineString(rawStep.geometry) ?? undefined,
          maneuver: {
            instruction,
            type: rawStep.maneuver?.type,
            modifier: rawStep.maneuver?.modifier,
            location: maneuverLoc ?? geometry.coordinates[0],
          },
        });
      }
    }

    const result: DirectionsResult = {
      geometry,
      distanceMeters: Number.isFinite(primaryRoute.distance) ? primaryRoute.distance : 0,
      durationSeconds: Number.isFinite(primaryRoute.duration) ? primaryRoute.duration : 0,
      steps,
    };

    console.info('[MapboxDirections] Route calculated successfully', {
      durationMs: Date.now() - startedAt,
      distanceMeters: Math.round(result.distanceMeters),
      durationSeconds: Math.round(result.durationSeconds),
      coordinatesCount: result.geometry.coordinates.length,
      stepsCount: result.steps.length,
    });

    return result;
  }
}

export default new MapboxDirectionsService();
