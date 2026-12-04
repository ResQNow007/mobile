import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import STORAGE_KEYS from "../constants/storageKeys";

let cachedDeviceId: string | null = null;
let pendingDeviceIdPromise: Promise<string> | null = null;

async function readStoredDeviceId(): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem(STORAGE_KEYS.deviceId);
      }
      return null;
    }
    return await SecureStore.getItemAsync(STORAGE_KEYS.deviceId);
  } catch {
    return null;
  }
}

async function persistDeviceId(id: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEYS.deviceId, id);
      }
      return;
    }
    await SecureStore.setItemAsync(STORAGE_KEYS.deviceId, id);
  } catch {
    // ignore storage errors
  }
}

export const getDeviceId = async (): Promise<string> => {
  if (cachedDeviceId) return cachedDeviceId;
  if (pendingDeviceIdPromise) return pendingDeviceIdPromise;

  pendingDeviceIdPromise = (async () => {
    try {
      const existing = await readStoredDeviceId();
      if (existing) {
        cachedDeviceId = existing;
        return existing;
      }

      const randomPart = Math.random().toString(36).substring(2, 10);
      const deviceName = Device.modelName || Device.deviceName || "device";
      const generated = `${Platform.OS}-${deviceName}-${randomPart}`.replace(/\s+/g, "-");
      cachedDeviceId = generated;
      await persistDeviceId(generated);
      return generated;
    } finally {
      pendingDeviceIdPromise = null;
    }
  })();

  return pendingDeviceIdPromise;
};

export const getDeviceName = (): string => {
  return Device.modelName || Device.deviceName || `${Platform.OS} Device`;
};

export const getPlatformName = (): string => {
  return Platform.OS.toUpperCase();
};
