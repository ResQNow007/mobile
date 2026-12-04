import { store } from "@/src/core/redux/store";
import TokenStorageService from "@/src/core/services/TokenStorageService";
import { AuthenticationError } from "@/src/core/errors/exceptions";
import AuthApis from "../apis/AuthApis";
import { UserProfileData } from "../models/UserProfile";
import {
  login,
  logout,
  setBootstrapping,
  setOfflineUnavailable,
} from "../presentation/redux/slicer";
import PushNotificationService from "@/src/features/notifications/services/PushNotificationService";
import { resetGeolocation } from "@/src/features/geolocation/presentation/redux/geolocationSlice";
import { stopSharedLocationTracking } from "@/src/features/geolocation/hooks/useLocation";
import DemoMovementSimulator from "@/src/features/demo/services/DemoMovementSimulator";

export interface AuthBootstrapResult {
  isAuthenticated: boolean;
  isOffline?: boolean;
  user: UserProfileData | null;
}

class AuthBootstrapService {
  /**
   * Initializes auth state when the app launches.
   * Never fabricates a dummy profile when the server is unreachable.
   */
  async startBootstrap(): Promise<AuthBootstrapResult> {
    store.dispatch(setBootstrapping(true));
    store.dispatch(setOfflineUnavailable(false));

    try {
      const tokens = await TokenStorageService.getTokens();

      if (!tokens || !tokens.refreshToken) {
        store.dispatch(logout());
        return { isAuthenticated: false, user: null };
      }

      const isAccessValid = TokenStorageService.isValidToken(tokens.accessExp);

      if (isAccessValid) {
        try {
          const user = await AuthApis.getMe();
          store.dispatch(login(user));
          return { isAuthenticated: true, user };
        } catch (error) {
          if (error instanceof AuthenticationError) {
            await TokenStorageService.clearTokens();
            store.dispatch(logout());
            return { isAuthenticated: false, user: null };
          }
          // Network or server unavailability: show honest offline/retry screen instead of fake user
          store.dispatch(setOfflineUnavailable(true));
          return { isAuthenticated: false, isOffline: true, user: null };
        }
      }

      const isRefreshValid = TokenStorageService.isValidToken(tokens.refreshExp);

      if (!isRefreshValid) {
        await TokenStorageService.clearTokens();
        store.dispatch(logout());
        return { isAuthenticated: false, user: null };
      }

      try {
        const authData = await AuthApis.refresh(tokens.refreshToken);
        await TokenStorageService.saveTokens(authData.tokens);
        store.dispatch(login(authData.user));
        return { isAuthenticated: true, user: authData.user };
      } catch (refreshErr) {
        if (refreshErr instanceof AuthenticationError) {
          await TokenStorageService.clearTokens();
          store.dispatch(logout());
          return { isAuthenticated: false, user: null };
        }
        store.dispatch(setOfflineUnavailable(true));
        return { isAuthenticated: false, isOffline: true, user: null };
      }
    } catch {
      store.dispatch(setOfflineUnavailable(true));
      return { isAuthenticated: false, isOffline: true, user: null };
    } finally {
      store.dispatch(setBootstrapping(false));
    }
  }

  /**
   * Performs clean user logout for the current session.
   */
  async performLogout(): Promise<void> {
    try {
      await PushNotificationService.unregisterCurrentDevice();
      const refreshToken = await TokenStorageService.getRefreshToken();
      if (refreshToken) {
        await AuthApis.logout(refreshToken).catch((e) =>
          console.warn("[AuthBootstrap] Backend logout notification failed:", e)
        );
      }
    } catch {
      // ignore
    } finally {
      DemoMovementSimulator.stop();
      stopSharedLocationTracking();
      await TokenStorageService.clearTokens();
      store.dispatch(resetGeolocation());
      store.dispatch(logout());
    }
  }

  /**
   * Revokes all sessions for the user and clears local tokens immediately.
   */
  async performLogoutAll(): Promise<void> {
    try {
      await PushNotificationService.unregisterCurrentDevice();
      await AuthApis.logoutAll().catch((e) =>
        console.warn("[AuthBootstrap] Backend logout-all failed:", e)
      );
    } finally {
      DemoMovementSimulator.stop();
      stopSharedLocationTracking();
      await TokenStorageService.clearTokens();
      store.dispatch(resetGeolocation());
      store.dispatch(logout());
    }
  }
}

export default new AuthBootstrapService();
