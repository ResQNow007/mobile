import { Platform } from 'react-native';

const getDefaultBaseUrl = (): string => {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  return 'https://api.tudume.me';
};

const ENDPOINT = {
  timeout: 15000, // 15s

  get baseUrl(): string {
    return getDefaultBaseUrl();
  },

  auth: {
    register: '/api/v1/auth/register',
    login: '/api/v1/auth/login',
    refresh: '/api/v1/auth/refresh',
    logout: '/api/v1/auth/logout',
    logoutAll: '/api/v1/auth/logout-all',
  },

  users: {
    me: '/api/v1/users/me',
    byId: (id: string) => `/api/v1/users/${id}`,
  },

  locations: {
    update: '/api/v1/locations',
    me: '/api/v1/locations/me',
    nearbyResponders: '/api/v1/locations/responders/nearby',
    availability: '/api/v1/responders/availability',
  },

  incidents: {
    create: '/api/v1/incidents',
    my: '/api/v1/incidents/my',
    nearby: '/api/v1/incidents/nearby',
    byId: (id: string) => `/api/v1/incidents/${id}`,
    responders: (id: string) => `/api/v1/incidents/${id}/responders`,
    accept: (id: string) => `/api/v1/incidents/${id}/accept`,
    decline: (id: string) => `/api/v1/incidents/${id}/decline`,
    responderStatus: (id: string) => `/api/v1/incidents/${id}/responders/status`,
    resolve: (id: string) => `/api/v1/incidents/${id}/resolve`,
    cancel: (id: string) => `/api/v1/incidents/${id}/cancel`,
  },

  simulations: {
    base: '/api/v1/simulations',
    byId: (id: string) => `/api/v1/simulations/${id}`,
    pause: (id: string) => `/api/v1/simulations/${id}/pause`,
    resume: (id: string) => `/api/v1/simulations/${id}/resume`,
    stop: (id: string) => `/api/v1/simulations/${id}/stop`,
  },

  admin: {
    stats: '/api/v1/admin/users/stats',
    users: '/api/v1/admin/users',
    updateRoles: (userId: string) => `/api/v1/admin/users/${userId}/roles`,
    suspend: (userId: string) => `/api/v1/admin/users/${userId}/suspend`,
    reactivate: (userId: string) => `/api/v1/admin/users/${userId}/reactivate`,
    ban: (userId: string) => `/api/v1/admin/users/${userId}/ban`,
  },
} as const;

export default ENDPOINT;
