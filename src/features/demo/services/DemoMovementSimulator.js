"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEMO_SIMULATED_ACCURACY_METERS = void 0;
const routeGeometryUtils_1 = require("@/src/features/map/utils/routeGeometryUtils");
const demoSlice_1 = require("../presentation/redux/demoSlice");
exports.DEMO_SIMULATED_ACCURACY_METERS = 8.4;
const VISUAL_TICK_INTERVAL_MS = 1_000;
/**
 * Interpolates progressive movement along a GeoJSON LineString using real elapsed time
 * and a configurable speed in km/h, decoupling smooth visual updates from backend emissions.
 */
class DemoMovementSimulator {
    geometry = null;
    cumulativeDistances = [];
    totalDistanceMeters = 0;
    status = 'IDLE';
    speedKmh = demoSlice_1.DEFAULT_DEMO_SPEED_KMH;
    emitIntervalMs = demoSlice_1.DEFAULT_DEMO_EMIT_INTERVAL_MS;
    accumulatedDistanceMeters = 0;
    segmentStartedAtMs = null;
    currentPosition = null;
    visualTimer = null;
    backendTimer = null;
    backendListeners = new Set();
    snapshotListeners = new Set();
    completionListeners = new Set();
    buildLocationCoordinates(pos) {
        return {
            latitude: pos.latitude,
            longitude: pos.longitude,
            accuracy: exports.DEMO_SIMULATED_ACCURACY_METERS,
            timestamp: Date.now(),
        };
    }
    getSpeedMetersPerSecond() {
        return (this.speedKmh * 1000) / 3600;
    }
    computeLiveTraveledMeters(nowMs = Date.now()) {
        if (this.status !== 'RUNNING' || this.segmentStartedAtMs === null) {
            return this.accumulatedDistanceMeters;
        }
        const elapsedSec = Math.max(0, (nowMs - this.segmentStartedAtMs) / 1000);
        const nextDistance = this.accumulatedDistanceMeters + elapsedSec * this.getSpeedMetersPerSecond();
        return Math.min(this.totalDistanceMeters, nextDistance);
    }
    interpolateAtDistance(distanceMeters) {
        const coords = this.geometry?.coordinates;
        if (!coords || coords.length === 0)
            return this.currentPosition;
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
                const fraction = segLen > 0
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
    clearTimers() {
        if (this.visualTimer) {
            clearInterval(this.visualTimer);
            this.visualTimer = null;
        }
        if (this.backendTimer) {
            clearInterval(this.backendTimer);
            this.backendTimer = null;
        }
    }
    emitSnapshot(traveledDistanceMeters) {
        const snapshot = {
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
            }
            catch {
                // Ignore listener errors
            }
        });
    }
    emitBackendCoordinate(pos) {
        const payload = this.buildLocationCoordinates(pos);
        this.backendListeners.forEach((listener) => {
            try {
                listener(payload);
            }
            catch {
                // Ignore listener errors
            }
        });
    }
    emitCompletion(pos) {
        const payload = this.buildLocationCoordinates(pos);
        this.completionListeners.forEach((listener) => {
            try {
                listener(payload);
            }
            catch {
                // Ignore listener errors
            }
        });
    }
    advanceSimulation(emitToBackend) {
        if (this.status !== 'RUNNING')
            return;
        const now = Date.now();
        const traveled = this.computeLiveTraveledMeters(now);
        const nextPos = this.interpolateAtDistance(traveled);
        if (nextPos) {
            this.currentPosition = nextPos;
        }
        const reachedDestination = this.totalDistanceMeters <= 0 || traveled >= this.totalDistanceMeters - 0.01;
        if (reachedDestination) {
            this.accumulatedDistanceMeters = this.totalDistanceMeters;
            this.segmentStartedAtMs = null;
            this.status = 'COMPLETED';
            this.clearTimers();
            const finalPos = this.interpolateAtDistance(this.totalDistanceMeters) ?? this.currentPosition;
            if (finalPos) {
                this.currentPosition = finalPos;
                this.emitSnapshot(this.totalDistanceMeters);
                this.emitBackendCoordinate(finalPos);
                this.emitCompletion(finalPos);
            }
            else {
                this.emitSnapshot(this.totalDistanceMeters);
            }
            return;
        }
        this.emitSnapshot(traveled);
        if (emitToBackend && this.currentPosition) {
            this.emitBackendCoordinate(this.currentPosition);
        }
    }
    startTimers() {
        this.clearTimers();
        this.visualTimer = setInterval(() => {
            this.advanceSimulation(false);
        }, VISUAL_TICK_INTERVAL_MS);
        this.backendTimer = setInterval(() => {
            this.advanceSimulation(true);
        }, this.emitIntervalMs);
    }
    setAnchorPosition(position) {
        if (this.status === 'RUNNING')
            return;
        this.currentPosition = position ? { ...position } : null;
        this.emitSnapshot(this.accumulatedDistanceMeters);
    }
    getCurrentPosition() {
        if (!this.currentPosition)
            return null;
        return this.buildLocationCoordinates(this.currentPosition);
    }
    getRouteGeometry() {
        return this.geometry;
    }
    getSnapshot() {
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
    isRunning() {
        return this.status === 'RUNNING';
    }
    isActive() {
        return this.status === 'RUNNING' || this.status === 'PAUSED';
    }
    loadRoute(geometry) {
        this.clearTimers();
        this.geometry = {
            type: 'LineString',
            coordinates: geometry.coordinates.map(([lon, lat]) => [lon, lat]),
        };
        const coords = this.geometry.coordinates;
        this.cumulativeDistances = [0];
        let total = 0;
        for (let i = 0; i < coords.length - 1; i++) {
            const segMeters = (0, routeGeometryUtils_1.haversineDistanceMeters)({ longitude: coords[i][0], latitude: coords[i][1] }, { longitude: coords[i + 1][0], latitude: coords[i + 1][1] });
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
    setSpeedKmh(nextSpeedKmh) {
        if (!Number.isFinite(nextSpeedKmh) || nextSpeedKmh <= 0)
            return;
        if (this.status === 'RUNNING') {
            const now = Date.now();
            this.accumulatedDistanceMeters = this.computeLiveTraveledMeters(now);
            this.segmentStartedAtMs = now;
        }
        this.speedKmh = nextSpeedKmh;
        this.emitSnapshot(this.computeLiveTraveledMeters());
    }
    setEmitIntervalMs(nextIntervalMs) {
        if (!Number.isFinite(nextIntervalMs) || nextIntervalMs < 1_000)
            return;
        this.emitIntervalMs = nextIntervalMs;
        if (this.status === 'RUNNING') {
            this.startTimers();
        }
        this.emitSnapshot(this.computeLiveTraveledMeters());
    }
    start() {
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
    pause() {
        if (this.status !== 'RUNNING')
            return;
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
    resume() {
        if (this.status !== 'PAUSED')
            return;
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
    stop() {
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
    reset(anchorPosition = null) {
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
    subscribeBackendPositions(listener) {
        this.backendListeners.add(listener);
        return () => {
            this.backendListeners.delete(listener);
        };
    }
    subscribeSnapshots(listener) {
        this.snapshotListeners.add(listener);
        return () => {
            this.snapshotListeners.delete(listener);
        };
    }
    subscribeCompletion(listener) {
        this.completionListeners.add(listener);
        return () => {
            this.completionListeners.delete(listener);
        };
    }
}
exports.default = new DemoMovementSimulator();
