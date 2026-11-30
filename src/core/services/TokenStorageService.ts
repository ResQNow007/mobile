import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import STORAGE_KEYS from "../constants/storageKeys";

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType?: string;
  accessTokenExpiresAt?: string;
  refreshTokenExpiresAt?: string;
  accessExp: number; // Unix timestamp in seconds
  refreshExp: number; // Unix timestamp in seconds
}

// In-memory fallback for environments without SecureStore/localStorage
let memoryStore: Record<string, string> = {};

class TokenStorageService {
  private async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === "web") {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem(key, value);
          return;
        }
      } catch (e) {
        // Fallback to memory
      }
      memoryStore[key] = value;
      return;
    }

    await SecureStore.setItemAsync(key, value);
  }

  private async getItem(key: string): Promise<string | null> {
    if (Platform.OS === "web") {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          return window.localStorage.getItem(key);
        }
      } catch (e) {
        // Fallback to memory
      }
      return memoryStore[key] || null;
    }

    return await SecureStore.getItemAsync(key);
  }

  private async deleteItem(key: string): Promise<void> {
    if (Platform.OS === "web") {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.removeItem(key);
          return;
        }
      } catch (e) {
        // Fallback to memory
      }
      delete memoryStore[key];
      return;
    }

    await SecureStore.deleteItemAsync(key);
  }

  /* =========================================================
     SAVE TOKENS
  ========================================================= */
  async saveTokens(tokenData: {
    accessToken: string;
    refreshToken: string;
    tokenType?: string;
    accessTokenExpiresAt?: string | number;
    refreshTokenExpiresAt?: string | number;
  }): Promise<boolean> {
    try {
      const now = Math.floor(Date.now() / 1000);

      const accessExp = this.parseExpiry(
        tokenData.accessTokenExpiresAt,
        now + 15 * 60 // 15 mins default
      );

      const refreshExp = this.parseExpiry(
        tokenData.refreshTokenExpiresAt,
        now + 7 * 24 * 3600 // 7 days default
      );

      const tokens: AuthTokens = {
        accessToken: tokenData.accessToken,
        refreshToken: tokenData.refreshToken,
        tokenType: tokenData.tokenType || "Bearer",
        accessTokenExpiresAt:
          typeof tokenData.accessTokenExpiresAt === "string"
            ? tokenData.accessTokenExpiresAt
            : undefined,
        refreshTokenExpiresAt:
          typeof tokenData.refreshTokenExpiresAt === "string"
            ? tokenData.refreshTokenExpiresAt
            : undefined,
        accessExp,
        refreshExp,
      };

      await this.setItem(STORAGE_KEYS.authTokens, JSON.stringify(tokens));
      return true;
    } catch (error) {
      console.error("[TokenStorageService.saveTokens] Error:", error);
      throw error;
    }
  }

  private parseExpiry(
    exp: string | number | undefined,
    defaultTimestamp: number
  ): number {
    if (!exp) return defaultTimestamp;

    if (typeof exp === "number") {
      // If duration in milliseconds
      if (exp > 1000000000000) {
        return Math.floor(exp / 1000);
      }
      // If duration in seconds from now (e.g. 900)
      if (exp < 1000000000) {
        return Math.floor(Date.now() / 1000) + exp;
      }
      // Already a unix timestamp in seconds
      return Math.floor(exp);
    }

    if (typeof exp === "string") {
      const parsed = Date.parse(exp);
      if (!isNaN(parsed)) {
        return Math.floor(parsed / 1000);
      }
    }

    return defaultTimestamp;
  }

  /* =========================================================
     GET TOKENS
  ========================================================= */
  async getTokens(): Promise<AuthTokens | null> {
    try {
      const data = await this.getItem(STORAGE_KEYS.authTokens);
      if (!data) return null;
      return JSON.parse(data) as AuthTokens;
    } catch (error) {
      console.error("[TokenStorageService.getTokens] Error:", error);
      return null;
    }
  }

  async getAccessToken(): Promise<string | null> {
    const tokens = await this.getTokens();
    return tokens?.accessToken || null;
  }

  async getRefreshToken(): Promise<string | null> {
    const tokens = await this.getTokens();
    return tokens?.refreshToken || null;
  }

  /* =========================================================
     CLEAR
  ========================================================= */
  async clearTokens(): Promise<void> {
    try {
      await this.deleteItem(STORAGE_KEYS.authTokens);
      await this.deleteItem(STORAGE_KEYS.user);
    } catch (error) {
      console.error("[TokenStorageService.clearTokens] Error:", error);
    }
  }

  /* =========================================================
     EXPIRATION CHECK
  ========================================================= */
  isValidToken(exp?: number): boolean {
    if (!exp) return false;
    const now = Math.floor(Date.now() / 1000);
    const safetyMargin = 30; // 30 seconds buffer
    return now < exp - safetyMargin;
  }

  async isAccessTokenValid(): Promise<boolean> {
    const tokens = await this.getTokens();
    if (!tokens) return false;
    return this.isValidToken(tokens.accessExp);
  }

  async isRefreshTokenValid(): Promise<boolean> {
    const tokens = await this.getTokens();
    if (!tokens) return false;
    return this.isValidToken(tokens.refreshExp);
  }
}

export default new TokenStorageService();
