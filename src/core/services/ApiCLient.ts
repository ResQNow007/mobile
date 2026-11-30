import NetInfo from "@react-native-community/netinfo";
import axios, {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from "axios";
import ENDPOINT from "../constants/endpoints";
import {
  AuthenticationError,
  NetworkError,
  ServerInternalError,
  ServerUnreachableError,
  TimeoutError,
  ValidationError,
} from "../errors/exceptions";
import TokenStorageService from "./TokenStorageService";
import { getDeviceId, getDeviceName, getPlatformName } from "../utils/deviceInfo";
import { store } from "../redux/store";
import { logout, setUser } from "../../features/authentification/presentation/redux/slicer";

/* =========================================================
   REFRESH QUEUE & MUTEX
========================================================= */

type QueueItem = {
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
};

let isRefreshing = false;
let failedQueue: QueueItem[] = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((item) => {
    if (error) {
      item.reject(error);
    } else if (token) {
      item.resolve(token);
    }
  });

  failedQueue = [];
};

/* =========================================================
   AXIOS INSTANCE
========================================================= */

const apiClient: AxiosInstance = axios.create({
  baseURL: ENDPOINT.baseUrl,
  timeout: ENDPOINT.timeout,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

/* =========================================================
   REQUEST INTERCEPTOR
========================================================= */

apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      // Attach JWT token if available
      const token = await TokenStorageService.getAccessToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }

      // Attach device and platform headers required by auth-service
      const deviceId = await getDeviceId();
      config.headers["X-Device-Id"] = deviceId;
      config.headers["X-Platform"] = getPlatformName();
      config.headers["X-Device-Name"] = getDeviceName();
    } catch (err) {
      console.warn("[apiClient] Error setting request headers:", err);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

/* =========================================================
   RESPONSE INTERCEPTOR
========================================================= */

const AUTH_BYPASS_URLS = [
  ENDPOINT.auth.login,
  ENDPOINT.auth.register,
  ENDPOINT.auth.refresh,
];

apiClient.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    if (!originalRequest) {
      return Promise.reject(await parseError(error));
    }

    const requestUrl = originalRequest.url || "";
    const isBypassUrl = AUTH_BYPASS_URLS.some((url) => requestUrl.includes(url));

    /* =========================================================
       401 UNAUTHORIZED HANDLING -> REFRESH TOKEN ROTATION
    ========================================================= */
    if (error.response?.status === 401 && !originalRequest._retry && !isBypassUrl) {
      if (isRefreshing) {
        // Queue the request until token refresh completes
        return new Promise<any>((resolve, reject) => {
          failedQueue.push({
            resolve: (token: string) => {
              originalRequest.headers.Authorization = `Bearer ${token}`;
              resolve(apiClient(originalRequest));
            },
            reject: (err) => {
              reject(err);
            },
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshToken = await TokenStorageService.getRefreshToken();
        if (!refreshToken) {
          throw new AuthenticationError("Aucun jeton de rafraîchissement disponible");
        }

        // Call backend refresh endpoint without interceptors
        const refreshResponse = await axios.post(
          `${ENDPOINT.baseUrl}${ENDPOINT.auth.refresh}`,
          { refreshToken },
          {
            headers: {
              "Content-Type": "application/json",
            },
            timeout: ENDPOINT.timeout,
          }
        );

        const authData = refreshResponse.data;
        const tokens = authData.tokens;
        const user = authData.user;

        if (!tokens?.accessToken) {
          throw new AuthenticationError("Réponse de rafraîchissement invalide");
        }

        // Save new rotated tokens
        await TokenStorageService.saveTokens(tokens);

        if (user) {
          store.dispatch(setUser(user));
        }

        processQueue(null, tokens.accessToken);

        originalRequest.headers.Authorization = `Bearer ${tokens.accessToken}`;
        return apiClient(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        await TokenStorageService.clearTokens();
        store.dispatch(logout());
        return Promise.reject(
          new AuthenticationError("Session expirée, veuillez vous reconnecter")
        );
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(await parseError(error));
  }
);

/* =========================================================
   ERROR PARSER
========================================================= */

const parseError = async (error: AxiosError): Promise<Error> => {
  if (error.code === "ECONNABORTED") {
    return new TimeoutError("Le délai d'attente est dépassé, veuillez réessayer");
  }

  if (error.response) {
    const status = error.response.status;
    const data: any = error.response.data;

    let message = data?.message;

    // Handle Spring validation errors map: { field: message }
    if (data?.validationErrors && typeof data.validationErrors === "object") {
      const errorMessages = Object.values(data.validationErrors);
      if (errorMessages.length > 0) {
        message = errorMessages.join(". ");
      }
    }

    if (status === 401) {
      return new AuthenticationError(message || "Identifiants invalides");
    }

    if (status === 403) {
      return new AuthenticationError(
        message || "Compte suspendu ou accès non autorisé",
        403
      );
    }

    if (status === 409) {
      return new ValidationError(
        message || "Un compte existe déjà avec cette adresse e-mail",
        409
      );
    }

    if (status >= 400 && status < 500) {
      return new ValidationError(message || "Requête invalide", status, data);
    }

    if (status >= 500) {
      return new ServerInternalError(
        message || "Une erreur est survenue sur le serveur"
      );
    }
  }

  // Network offline / unreachable check
  if (error.request && !error.response) {
    try {
      const net = await NetInfo.fetch();
      if (!net.isConnected || !net.isInternetReachable) {
        return new NetworkError("Aucune connexion Internet détectée");
      }
    } catch {
      // ignore
    }
    return new ServerUnreachableError(
      "Impossible de joindre le serveur. Vérifiez votre connexion"
    );
  }

  return new Error(error.message || "Une erreur inattendue est survenue");
};

export default apiClient;
