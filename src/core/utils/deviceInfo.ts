import * as Device from "expo-device";
import { Platform } from "react-native";
import TokenStorageService from "../services/TokenStorageService";

let cachedDeviceId: string | null = null;

export const getDeviceId = async (): Promise<string> => {
  if (cachedDeviceId) return cachedDeviceId;

  // Generate or retrieve stored device ID
  try {
    const stored = await TokenStorageService.getTokens();
    // If we have an existing session, we can reuse device ID if stored
  } catch (e) {
    // ignore
  }

  // Create a pseudo-unique ID based on device info
  const randomPart = Math.random().toString(36).substring(2, 10);
  const deviceName = Device.modelName || Device.deviceName || "device";
  cachedDeviceId = `${Platform.OS}-${deviceName}-${randomPart}`.replace(/\s+/g, "-");
  return cachedDeviceId;
};

export const getDeviceName = (): string => {
  return Device.modelName || Device.deviceName || `${Platform.OS} Device`;
};

export const getPlatformName = (): string => {
  return Platform.OS.toUpperCase();
};
