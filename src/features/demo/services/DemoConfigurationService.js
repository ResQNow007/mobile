"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const SecureStore = __importStar(require("expo-secure-store"));
const react_native_1 = require("react-native");
const storageKeys_1 = __importDefault(require("@/src/core/constants/storageKeys"));
const DEFAULT_DEMO_CONFIGURATION = {
    hasConfigured: false,
    mode: 'NORMAL',
    initialPosition: null,
};
let memoryFallbackStore = {};
function isValidLatLon(value) {
    if (!value || typeof value !== 'object')
        return false;
    const candidate = value;
    return (typeof candidate.latitude === 'number' &&
        Number.isFinite(candidate.latitude) &&
        candidate.latitude >= -90 &&
        candidate.latitude <= 90 &&
        typeof candidate.longitude === 'number' &&
        Number.isFinite(candidate.longitude) &&
        candidate.longitude >= -180 &&
        candidate.longitude <= 180);
}
/**
 * Persists and caches the user's location mode (DEMO vs NORMAL) and initial DEMO position.
 */
class DemoConfigurationService {
    cachedConfig = { ...DEFAULT_DEMO_CONFIGURATION };
    isLoaded = false;
    loadPromise = null;
    async readRaw() {
        if (react_native_1.Platform.OS === 'web') {
            try {
                if (typeof window !== 'undefined' && window.localStorage) {
                    return window.localStorage.getItem(storageKeys_1.default.demoConfig);
                }
            }
            catch {
                // Fallback to memory
            }
            return memoryFallbackStore[storageKeys_1.default.demoConfig] ?? null;
        }
        return await SecureStore.getItemAsync(storageKeys_1.default.demoConfig);
    }
    async writeRaw(value) {
        if (react_native_1.Platform.OS === 'web') {
            try {
                if (typeof window !== 'undefined' && window.localStorage) {
                    window.localStorage.setItem(storageKeys_1.default.demoConfig, value);
                    return;
                }
            }
            catch {
                // Fallback to memory
            }
            memoryFallbackStore[storageKeys_1.default.demoConfig] = value;
            return;
        }
        await SecureStore.setItemAsync(storageKeys_1.default.demoConfig, value);
    }
    async load() {
        if (this.isLoaded) {
            return { ...this.cachedConfig };
        }
        if (this.loadPromise) {
            return this.loadPromise;
        }
        this.loadPromise = (async () => {
            try {
                const raw = await this.readRaw();
                if (raw) {
                    const parsed = JSON.parse(raw);
                    const mode = parsed.mode === 'DEMO' ? 'DEMO' : 'NORMAL';
                    const initialPosition = isValidLatLon(parsed.initialPosition)
                        ? {
                            latitude: parsed.initialPosition.latitude,
                            longitude: parsed.initialPosition.longitude,
                        }
                        : null;
                    const hasConfigured = Boolean(parsed.hasConfigured) &&
                        (mode === 'NORMAL' || initialPosition !== null);
                    this.cachedConfig = {
                        hasConfigured,
                        mode: mode === 'DEMO' && initialPosition === null ? 'NORMAL' : mode,
                        initialPosition,
                    };
                }
            }
            catch (err) {
                console.warn('[DemoConfigurationService] Failed to load config:', err);
                this.cachedConfig = { ...DEFAULT_DEMO_CONFIGURATION };
            }
            finally {
                this.isLoaded = true;
                this.loadPromise = null;
            }
            return { ...this.cachedConfig };
        })();
        return this.loadPromise;
    }
    getConfig() {
        return { ...this.cachedConfig };
    }
    isDemoMode() {
        return this.cachedConfig.mode === 'DEMO' && this.cachedConfig.initialPosition !== null;
    }
    getInitialDemoPosition() {
        return this.cachedConfig.initialPosition
            ? { ...this.cachedConfig.initialPosition }
            : null;
    }
    async saveConfig(nextConfig) {
        const normalized = {
            hasConfigured: nextConfig.hasConfigured,
            mode: nextConfig.mode,
            initialPosition: nextConfig.initialPosition
                ? {
                    latitude: nextConfig.initialPosition.latitude,
                    longitude: nextConfig.initialPosition.longitude,
                }
                : null,
        };
        if (normalized.mode === 'DEMO' && !normalized.initialPosition) {
            throw new Error('Une position initiale est requise pour activer le mode DEMO.');
        }
        this.cachedConfig = normalized;
        this.isLoaded = true;
        await this.writeRaw(JSON.stringify(normalized));
        return { ...normalized };
    }
    async enableNormalMode() {
        return this.saveConfig({
            hasConfigured: true,
            mode: 'NORMAL',
            initialPosition: this.cachedConfig.initialPosition,
        });
    }
    async enableDemoMode(initialPosition) {
        return this.saveConfig({
            hasConfigured: true,
            mode: 'DEMO',
            initialPosition,
        });
    }
}
exports.default = new DemoConfigurationService();
