export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface RescueZoneSummary {
  id: string;
  name: string;
  riskLevel: RiskLevel;
}

export interface RescueZoneResponse {
  id: string;
  name: string;
  riskLevel: RiskLevel;
  description?: string | null;
  active: boolean;
  createdAt: string;
  updatedAt?: string | null;
  createdBy?: string | null;
  geometry: GeoJsonPolygon;
}

export interface CreateRescueZoneRequest {
  name: string;
  riskLevel: RiskLevel;
  description?: string;
  geometry: GeoJsonPolygon;
}

export interface UpdateRescueZoneRequest {
  name: string;
  riskLevel: RiskLevel;
  description?: string;
  geometry?: GeoJsonPolygon;
  active?: boolean;
}

export const RISK_LEVEL_META: Record<
  RiskLevel,
  { key: RiskLevel; label: string; color: string; softBg: string }
> = {
  LOW: {
    key: 'LOW',
    label: 'Faible',
    color: '#1F9D6B',
    softBg: '#ECFDF5',
  },
  MEDIUM: {
    key: 'MEDIUM',
    label: 'Moyen',
    color: '#EAB308',
    softBg: '#FEFCE8',
  },
  HIGH: {
    key: 'HIGH',
    label: 'Élevé',
    color: '#F97316',
    softBg: '#FFF7ED',
  },
  CRITICAL: {
    key: 'CRITICAL',
    label: 'Critique',
    color: '#D72638',
    softBg: '#FEF2F2',
  },
};

export const RISK_LEVEL_LIST: RiskLevel[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

/**
 * Builds a closed GeoJSON Polygon (RFC 7946, [lon, lat] rings) from a list of vertices.
 */
export function buildClosedGeoJsonPolygon(vertices: [number, number][]): GeoJsonPolygon {
  if (vertices.length < 3) {
    throw new Error('Un polygone doit contenir au moins 3 sommets.');
  }
  const ring = vertices.map(([lon, lat]) => [lon, lat]);
  const [firstLon, firstLat] = ring[0];
  const [lastLon, lastLat] = ring[ring.length - 1];
  if (firstLon !== lastLon || firstLat !== lastLat) {
    ring.push([firstLon, firstLat]);
  }
  return {
    type: 'Polygon',
    coordinates: [ring],
  };
}

/**
 * Extracts editable exterior vertices (without the duplicate closing point) from a GeoJSON Polygon.
 */
export function extractExteriorVertices(geometry?: GeoJsonPolygon | null): [number, number][] {
  const ring = geometry?.coordinates?.[0];
  if (!Array.isArray(ring) || ring.length === 0) return [];
  const vertices: [number, number][] = [];
  for (let i = 0; i < ring.length; i++) {
    const pt = ring[i];
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lon = Number(pt[0]);
    const lat = Number(pt[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    if (
      i === ring.length - 1 &&
      vertices.length > 0 &&
      vertices[0][0] === lon &&
      vertices[0][1] === lat
    ) {
      continue;
    }
    vertices.push([lon, lat]);
  }
  return vertices;
}

/**
 * Computes the bounding box [minLon, minLat, maxLon, maxLat] of a GeoJSON Polygon.
 */
export function getPolygonBounds(
  geometry?: GeoJsonPolygon | null
): [[number, number], [number, number]] | null {
  const vertices = extractExteriorVertices(geometry);
  if (vertices.length === 0) return null;
  let minLon = vertices[0][0];
  let maxLon = vertices[0][0];
  let minLat = vertices[0][1];
  let maxLat = vertices[0][1];
  for (const [lon, lat] of vertices) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}
