import type {
  GeoJsonLineString,
  LatLonCoordinate,
} from '@/src/features/map/models/DirectionsModels';
import { haversineDistanceMeters } from '@/src/features/map/utils/routeGeometryUtils';
import type { LocationCoordinates } from '@/src/features/geolocation/models/LocationModels';
import {
  DEFAULT_DEMO_EMIT_INTERVAL_MS,
  DEFAULT_DEMO_SPEED_KMH,
  type SimulationStatus,
} from '../presentation/redux/demoSlice';

export const DEMO_SIMULATED_ACCURACY_METERS = 8.4;
const VISUAL_TICK_INTERVAL_MS = 1_000;

export interface SimulatorSnapshot {
  status: SimulationStatus;
  speedKmh: number;
  emitIntervalMs: number;
  totalDistanceMeters: number;
  traveledDistanceMeters: number;
  currentPosition: LatLonCoordinate | null;
}

type PositionListener = (coords: LocationCoordinates) => void;
type SnapshotListener = (snapshot: SimulatorSnapshot) => void;
type CompletionListener = (finalPosition: LocationCoordinates) => void;

/**
 * Interpolates progressive movement along a GeoJSON LineString using real elapsed time
 * and a configurable speed in km/h, decoupling smooth visual updates from backend emissions.
 */
class DemoMovementSimulator {
  private geometry: GeoJsonLineString | null = null;
  private cumulativeDistances: number[] = [];
  private totalDistanceMeters = 0;

  private status: SimulationStatus = 'IDLE';
  private speedKmh: number = DEFAULT_DEMO_SPEED_KMH;
  private emitIntervalMs: number = DEFAULT_DEMO_EMIT_INTERVAL_MS;

  private accumulatedDistanceMeters = 0;
  private segmentStartedAtMs: number | null = null;
  private currentPosition: LatLonCoordinate | null = null;

  private visualTimer: ReturnType<typeof setInterval> | null = null;
  private backendTimer: ReturnType<typeof setInterval> | null = null;

  private backendListeners = new Set<PositionListener>();
  private snapshotListeners = new Set<SnapshotListener>();
  private completionListeners = new Set<CompletionListener>();

  private buildLocationCoordinates(pos: LatLonCoordinate): LocationCoordinates {
    return {
      latitude: pos.latitude,
      longitude: pos.longitude,
      accuracy: DEMO_SIMULATED_ACCURACY_METERS,
      timestamp: Date.now(),
    };
  }

  private getSpeedMetersPerSecond(): number {
    return (this.speedKmh * 1000) / 3600;
  }

  private computeLiveTraveledMeters(nowMs: number = Date.now()): number {
    if (this.status !== 'RUNNING' || this.segmentStartedAtMs === null) {
      return this.accumulatedDistanceMeters;
    }
    const elapsedSec = Math.max(0, (nowMs - this.segmentStartedAtMs) / 1000);
    const nextDistance =
      this.accumulatedDistanceMeters + elapsedSec * this.getSpeedMetersPerSecond();
    return Math.min(this.totalDistanceMeters, nextDistance);
  }

  private interpolateAtDistance(distanceMeters: number): LatLonCoordinate | null {
    const coords = this.geometry?.coordinates;
    if (!coords || coords.length === 0) return this.currentPosition;
    if (coords.length === 1 || distanceMeters <= 0) {
      return { longitude: coords[0][0], latitude: coords[0][1] };
    }
    if (distanceMeters >= this.totalDistanceMeters) {
      const last = coords[coords.length - 1];
      return { longitude: last[0], latitude: last[1] };
    }

    for (let i = 0; i < coords.length - 1; i++) {
      const startDist = this.cumulativeDistances[i];
      const endDist = this.cumulativeDistances[i + 1];
      if (distanceMeters <= endDist || i === coords.length - 2) {
        const segLen = endDist - startDist;
        const fraction =
          segLen > 0
            ? Math.max(0, Math.min(1, (distanceMeters - startDist) / segLen))
            : 0;
        const [lonA, latA] = coords[i];
        const [lonB, latB] = coords[i + 1];
        return {
          longitude: lonA + fraction * (lonB - lonA),
          latitude: latA + fraction * (latB - latA),
        };
      }
    }

    const fallback = coords[coords.length - 1];
    return { longitude: fallback[0], latitude: fallback[1] };
  }

  private clearTimers(): void {
    if (this.visualTimer) {
      clearInterval(this.visualTimer);
      this.visualTimer = null;
    }
    if (this.backendTimer) {
      clearInterval(this.backendTimer);
      this.backendTimer = null;
    }
  }

  private emitSnapshot(traveledDistanceMeters: number): void {
    const snapshot: SimulatorSnapshot = {
      status: this.status,
      speedKmh: this.speedKmh,
      emitIntervalMs: this.emitIntervalMs,
      totalDistanceMeters: this.totalDistanceMeters,
      traveledDistanceMeters,
      currentPosition: this.currentPosition ? { ...this.currentPosition } : null,
    };
    this.snapshotListeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch {
        // Ignore listener errors
      }
    });
  }

  private emitBackendCoordinate(pos: LatLonCoordinate): void {
    const payload = this.buildLocationCoordinates(pos);
    this.backendListeners.forEach((listener) => {
      try {
        listener(payload);
      } catch {
        // Ignore listener errors
      }
    });
  }

  private emitCompletion(pos: LatLonCoordinate): void {
    const payload = this.buildLocationCoordinates(pos);
    this.completionListeners.forEach((listener) => {
      try {
        listener(payload);
      } catch {
        // Ignore listener errors
      }
    });
  }

  private advanceSimulation(emitToBackend: boolean): void {
    if (this.status !== 'RUNNING') return;

    const now = Date.now();
    const traveled = this.computeLiveTraveledMeters(now);
    const nextPos = this.interpolateAtDistance(traveled);

    if (nextPos) {
      this.currentPosition = nextPos;
    }

    const reachedDestination =
      this.totalDistanceMeters <= 0 || traveled >= this.totalDistanceMeters - 0.01;

    if (reachedDestination) {
      this.accumulatedDistanceMeters = this.totalDistanceMeters;
      this.segmentStartedAtMs = null;
      this.status = 'COMPLETED';
      this.clearTimers();

      const finalPos =
        this.interpolateAtDistance(this.totalDistanceMeters) ?? this.currentPosition;
      if (finalPos) {
        this.currentPosition = finalPos;
        this.emitSnapshot(this.totalDistanceMeters);
        this.emitBackendCoordinate(finalPos);
        this.emitCompletion(finalPos);
      } else {
        this.emitSnapshot(this.totalDistanceMeters);
      }
      return;
    }

    this.emitSnapshot(traveled);
    if (emitToBackend && this.currentPosition) {
      this.emitBackendCoordinate(this.currentPosition);
    }
  }

  private startTimers(): void {
    this.clearTimers();
    this.visualTimer = setInterval(() => {
      this.advanceSimulation(false);
    }, VISUAL_TICK_INTERVAL_MS);

    this.backendTimer = setInterval(() => {
      this.advanceSimulation(true);
    }, this.emitIntervalMs);
  }

  setAnchorPosition(position: LatLonCoordinate | null): void {
    if (this.status === 'RUNNING') return;
    this.currentPosition = position ? { ...position } : null;
    this.emitSnapshot(this.accumulatedDistanceMeters);
  }

  getCurrentPosition(): LocationCoordinates | null {
    if (!this.currentPosition) return null;
    return this.buildLocationCoordinates(this.currentPosition);
  }

  getRouteGeometry(): GeoJsonLineString | null {
    return this.geometry;
  }

  getSnapshot(): SimulatorSnapshot {
    const traveled = this.computeLiveTraveledMeters();
    return {
      status: this.status,
      speedKmh: this.speedKmh,
      emitIntervalMs: this.emitIntervalMs,
      totalDistanceMeters: this.totalDistanceMeters,
      traveledDistanceMeters: traveled,
      currentPosition: this.currentPosition ? { ...this.currentPosition } : null,
    };
  }

  isRunning(): boolean {
    return this.status === 'RUNNING';
  }

  isActive(): boolean {
    return this.status === 'RUNNING' || this.status === 'PAUSED';
  }

  loadRoute(geometry: GeoJsonLineString): void {
    this.clearTimers();
    this.geometry = {
      type: 'LineString',
      coordinates: geometry.coordinates.map(([lon, lat]) => [lon, lat]),
    };

    const coords = this.geometry.coordinates;
    this.cumulativeDistances = [0];
    let total = 0;
    for (let i = 0; i < coords.length - 1; i++) {
      const segMeters = haversineDistanceMeters(
        { longitude: coords[i][0], latitude: coords[i][1] },
        { longitude: coords[i + 1][0], latitude: coords[i + 1][1] }
      );
      total += segMeters;
      this.cumulativeDistances.push(total);
    }

    this.totalDistanceMeters = total;
    this.accumulatedDistanceMeters = 0;
    this.segmentStartedAtMs = null;
    this.status = 'IDLE';
    if (coords.length > 0) {
      this.currentPosition = { longitude: coords[0][0], latitude: coords[0][1] };
    }
    this.emitSnapshot(0);
  }

  setSpeedKmh(nextSpeedKmh: number): void {
    if (!Number.isFinite(nextSpeedKmh) || nextSpeedKmh <= 0) return;
    if (this.status === 'RUNNING') {
      const now = Date.now();
      this.accumulatedDistanceMeters = this.computeLiveTraveledMeters(now);
      this.segmentStartedAtMs = now;
    }
    this.speedKmh = nextSpeedKmh;
    this.emitSnapshot(this.computeLiveTraveledMeters());
  }

  setEmitIntervalMs(nextIntervalMs: number): void {
    if (!Number.isFinite(nextIntervalMs) || nextIntervalMs < 1_000) return;
    this.emitIntervalMs = nextIntervalMs;
    if (this.status === 'RUNNING') {
      this.startTimers();
    }
    this.emitSnapshot(this.computeLiveTraveledMeters());
  }

  start(): void {
    if (!this.geometry || this.geometry.coordinates.length < 2) {
      throw new Error("Aucun itinéraire valide n'est chargé pour la simulation.");
    }

    this.clearTimers();
    this.accumulatedDistanceMeters = 0;
    this.segmentStartedAtMs = Date.now();
    this.status = 'RUNNING';
    this.currentPosition = {
      longitude: this.geometry.coordinates[0][0],
      latitude: this.geometry.coordinates[0][1],
    };

    this.emitSnapshot(0);
    this.emitBackendCoordinate(this.currentPosition);

    if (this.totalDistanceMeters <= 0.01) {
      this.advanceSimulation(true);
      return;
    }

    this.startTimers();
  }

  pause(): void {
    if (this.status !== 'RUNNING') return;
    this.accumulatedDistanceMeters = this.computeLiveTraveledMeters(Date.now());
    this.segmentStartedAtMs = null;
    const pausedPos = this.interpolateAtDistance(this.accumulatedDistanceMeters);
    if (pausedPos) {
      this.currentPosition = pausedPos;
    }
    this.status = 'PAUSED';
    this.clearTimers();
    this.emitSnapshot(this.accumulatedDistanceMeters);
  }

  resume(): void {
    if (this.status !== 'PAUSED') return;
    if (this.accumulatedDistanceMeters >= this.totalDistanceMeters) {
      this.status = 'RUNNING';
      this.advanceSimulation(true);
      return;
    }
    this.segmentStartedAtMs = Date.now();
    this.status = 'RUNNING';
    this.emitSnapshot(this.accumulatedDistanceMeters);
    this.startTimers();
  }

  stop(): void {
    if (this.status === 'RUNNING') {
      this.accumulatedDistanceMeters = this.computeLiveTraveledMeters(Date.now());
      const lastPos = this.interpolateAtDistance(this.accumulatedDistanceMeters);
      if (lastPos) {
        this.currentPosition = lastPos;
      }
    }
    this.segmentStartedAtMs = null;
    this.status = 'IDLE';
    this.clearTimers();
    this.emitSnapshot(this.accumulatedDistanceMeters);
  }

  reset(anchorPosition: LatLonCoordinate | null = null): void {
    this.clearTimers();
    this.geometry = null;
    this.cumulativeDistances = [];
    this.totalDistanceMeters = 0;
    this.accumulatedDistanceMeters = 0;
    this.segmentStartedAtMs = null;
    this.status = 'IDLE';
    this.currentPosition = anchorPosition ? { ...anchorPosition } : null;
    this.emitSnapshot(0);
  }

  subscribeBackendPositions(listener: PositionListener): () => void {
    this.backendListeners.add(listener);
    return () => {
      this.backendListeners.delete(listener);
    };
  }

  subscribeSnapshots(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  subscribeCompletion(listener: CompletionListener): () => void {
    this.completionListeners.add(listener);
    return () => {
      this.completionListeners.delete(listener);
    };
  }
}

export default new DemoMovementSimulator();
