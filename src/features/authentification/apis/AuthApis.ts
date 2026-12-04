import ENDPOINT from "@/src/core/constants/endpoints";
import apiClient from "@/src/core/services/ApiCLient";
import { getDeviceId, getDeviceName, getPlatformName } from "@/src/core/utils/deviceInfo";
import { AuthResponse } from "../models/LoginResponse";
import { UserProfileData } from "../models/UserProfile";

export interface RegisterPayload {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface SessionDto {
  id: string;
  deviceId: string;
  deviceName?: string;
  platform?: string;
  ipAddress?: string;
  lastUsedAt?: string;
  createdAt: string;
  refreshTokenExpiresAt?: string;
}

class AuthApis {
  /**
   * Register a new user with full name, email, phone number, and password
   */
  async register(payload: RegisterPayload): Promise<AuthResponse> {
    const deviceId = await getDeviceId();
    const platform = getPlatformName();
    const deviceName = getDeviceName();

    const response = await apiClient.post<AuthResponse>(
      ENDPOINT.auth.register,
      payload,
      {
        headers: {
          "X-Device-Id": deviceId,
          "X-Platform": platform,
          "X-Device-Name": deviceName,
        },
      }
    );

    return response.data;
  }

  /**
   * Login with email and password
   */
  async login(payload: LoginPayload): Promise<AuthResponse> {
    const deviceId = await getDeviceId();
    const platform = getPlatformName();
    const deviceName = getDeviceName();

    const response = await apiClient.post<AuthResponse>(
      ENDPOINT.auth.login,
      {
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
        deviceId,
        deviceName,
        platform,
      }
    );

    return response.data;
  }

  /**
   * Refresh JWT access and refresh tokens
   */
  async refresh(refreshToken: string): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>(
      ENDPOINT.auth.refresh,
      { refreshToken }
    );

    return response.data;
  }

  /**
   * Logout current session
   */
  async logout(refreshToken: string): Promise<void> {
    await apiClient.post(ENDPOINT.auth.logout, { refreshToken });
  }

  /**
   * Logout all sessions for this user
   */
  async logoutAll(): Promise<void> {
    await apiClient.post(ENDPOINT.auth.logoutAll);
  }

  /**
   * Get current authenticated user details
   */
  async getMe(): Promise<UserProfileData> {
    const response = await apiClient.get<UserProfileData>(ENDPOINT.users.me);
    return response.data;
  }

  async getActiveSessions(): Promise<SessionDto[]> {
    const response = await apiClient.get<SessionDto[]>(ENDPOINT.sessions.active);
    return response.data || [];
  }

  async revokeSession(sessionId: string): Promise<void> {
    await apiClient.delete(ENDPOINT.sessions.revoke(sessionId));
  }
}

export default new AuthApis();
