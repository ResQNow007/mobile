"use strict";
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncSimulatorSnapshot = exports.clearDemoRouteSummary = exports.setDemoRouteSummary = exports.setDemoEmitIntervalMs = exports.setDemoSpeedKmh = exports.setDemoConfiguration = exports.hydrateDemoConfig = exports.DEFAULT_DEMO_EMIT_INTERVAL_MS = exports.DEFAULT_DEMO_SPEED_KMH = exports.DEMO_SPEED_OPTIONS = void 0;
const toolkit_1 = require("@reduxjs/toolkit");
exports.DEMO_SPEED_OPTIONS = [20, 30, 40, 50, 60, 80];
exports.DEFAULT_DEMO_SPEED_KMH = 40;
exports.DEFAULT_DEMO_EMIT_INTERVAL_MS = 15_000;
const initialState = {
    isHydrated: false,
    hasConfigured: false,
    mode: 'NORMAL',
    initialPosition: null,
    simulationStatus: 'IDLE',
    speedKmh: exports.DEFAULT_DEMO_SPEED_KMH,
    emitIntervalMs: exports.DEFAULT_DEMO_EMIT_INTERVAL_MS,
    totalDistanceMeters: 0,
    traveledDistanceMeters: 0,
    currentPosition: null,
    waypoints: [],
    routeDistanceMeters: 0,
    routeDurationSeconds: 0,
    routeCoordinatesCount: 0,
};
const demoSlice = (0, toolkit_1.createSlice)({
    name: 'demo',
    initialState,
    reducers: {
        hydrateDemoConfig: (state, action) => {
            state.isHydrated = true;
            state.hasConfigured = action.payload.hasConfigured;
            state.mode = action.payload.mode;
            state.initialPosition = action.payload.initialPosition;
            if (action.payload.mode === 'DEMO' && action.payload.initialPosition && !state.currentPosition) {
                state.currentPosition = action.payload.initialPosition;
            }
        },
        setDemoConfiguration: (state, action) => {
            state.isHydrated = true;
            state.hasConfigured = action.payload.hasConfigured;
            state.mode = action.payload.mode;
            state.initialPosition = action.payload.initialPosition;
            if (action.payload.mode === 'DEMO') {
                state.currentPosition = action.payload.initialPosition;
            }
            else {
                state.currentPosition = null;
                state.simulationStatus = 'IDLE';
                state.totalDistanceMeters = 0;
                state.traveledDistanceMeters = 0;
                state.waypoints = [];
                state.routeDistanceMeters = 0;
                state.routeDurationSeconds = 0;
                state.routeCoordinatesCount = 0;
            }
        },
        setDemoSpeedKmh: (state, action) => {
            state.speedKmh = action.payload;
        },
        setDemoEmitIntervalMs: (state, action) => {
            state.emitIntervalMs = action.payload;
        },
        setDemoRouteSummary: (state, action) => {
            state.waypoints = action.payload.waypoints;
            state.routeDistanceMeters = action.payload.distanceMeters;
            state.routeDurationSeconds = action.payload.durationSeconds;
            state.routeCoordinatesCount = action.payload.coordinatesCount;
        },
        clearDemoRouteSummary: (state) => {
            state.waypoints = [];
            state.routeDistanceMeters = 0;
            state.routeDurationSeconds = 0;
            state.routeCoordinatesCount = 0;
        },
        syncSimulatorSnapshot: (state, action) => {
            state.simulationStatus = action.payload.status;
            state.speedKmh = action.payload.speedKmh;
            state.emitIntervalMs = action.payload.emitIntervalMs;
            state.totalDistanceMeters = action.payload.totalDistanceMeters;
            state.traveledDistanceMeters = action.payload.traveledDistanceMeters;
            state.currentPosition = action.payload.currentPosition;
        },
    },
});
_a = demoSlice.actions, exports.hydrateDemoConfig = _a.hydrateDemoConfig, exports.setDemoConfiguration = _a.setDemoConfiguration, exports.setDemoSpeedKmh = _a.setDemoSpeedKmh, exports.setDemoEmitIntervalMs = _a.setDemoEmitIntervalMs, exports.setDemoRouteSummary = _a.setDemoRouteSummary, exports.clearDemoRouteSummary = _a.clearDemoRouteSummary, exports.syncSimulatorSnapshot = _a.syncSimulatorSnapshot;
exports.default = demoSlice.reducer;
