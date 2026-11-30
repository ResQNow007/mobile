import { store } from "@/src/core/redux/store";
import TokenStorageService from "@/src/core/services/TokenStorageService";
import AuthApis from "../apis/AuthApis";
import { UserProfileData } from "../models/UserProfile";
import { login, logout, setBootstrapping } from "../presentation/redux/slicer";

export interface AuthBootstrapResult {
  isAuthenticated: boolean;
  user: UserProfileData | null;
}

class AuthBootstrapService {
  /**
   * Initializes auth state when the app launches
   */
  async startBootstrap(): Promise<AuthBootstrapResult> {
    console.log("[AuthBootstrap] Starting authentication bootstrap...");

    try {
      const tokens = await TokenStorageService.getTokens();

      if (!tokens || !tokens.refreshToken) {
        console.log("[AuthBootstrap] No tokens found");
        store.dispatch(logout());
        return { isAuthenticated: false, user: null };
      }

      console.log("[AuthBootstrap] Tokens found, verifying expiration...");

      // 1. Check if access token is currently valid
      const isAccessValid = TokenStorageService.isValidToken(tokens.accessExp);

      if (isAccessValid) {
        console.log("[AuthBootstrap] Access token is valid. Fetching current user...");
        try {
          const user = await AuthApis.getMe();
          store.dispatch(login(user));
          return { isAuthenticated: true, user };
        } catch (error) {
          console.warn("[AuthBootstrap] Failed to fetch user with valid token:", error);
          // If network error, still allow session if tokens exist
          const dummyUser: UserProfileData = {
            id: "",
            fullName: "Utilisateur",
            email: "",
          };
          store.dispatch(login(dummyUser));
          return { isAuthenticated: true, user: dummyUser };
        }
      }

      // 2. Access token is expired, check refresh token
      const isRefreshValid = TokenStorageService.isValidToken(tokens.refreshExp);

      if (!isRefreshValid) {
        console.log("[AuthBootstrap] Refresh token is expired. Logging out...");
        await TokenStorageService.clearTokens();
        store.dispatch(logout());
        return { isAuthenticated: false, user: null };
      }

      // 3. Attempt refresh token rotation
      console.log("[AuthBootstrap] Refreshing tokens...");
      try {
        const authData = await AuthApis.refresh(tokens.refreshToken);
        await TokenStorageService.saveTokens(authData.tokens);
        store.dispatch(login(authData.user));
        return { isAuthenticated: true, user: authData.user };
      } catch (refreshErr) {
        console.warn("[AuthBootstrap] Refresh token rejected by server:", refreshErr);
        await TokenStorageService.clearTokens();
        store.dispatch(logout());
        return { isAuthenticated: false, user: null };
      }
    } catch (err) {
      console.error("[AuthBootstrap] Unexpected error during bootstrap:", err);
      await TokenStorageService.clearTokens();
      store.dispatch(logout());
      return { isAuthenticated: false, user: null };
    } finally {
      store.dispatch(setBootstrapping(false));
    }
  }

  /**
   * Performs clean user logout
   */
  async performLogout(): Promise<void> {
    try {
      const refreshToken = await TokenStorageService.getRefreshToken();
      if (refreshToken) {
        await AuthApis.logout(refreshToken).catch((e) =>
          console.warn("[AuthBootstrap] Backend logout notification failed:", e)
        );
      }
    } catch (e) {
      // ignore
    } finally {
      await TokenStorageService.clearTokens();
      store.dispatch(logout());
    }
  }
}

export default new AuthBootstrapService();
