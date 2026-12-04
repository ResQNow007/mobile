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

  get realtimeWsUrl(): string {
    const base = getDefaultBaseUrl().replace(/\/+$/, '');
    if (base.startsWith('https://')) {
      return base.replace(/^https:\/\//, 'wss://') + '/api/v1/realtime';
    }
    return base.replace(/^http:\/\//, 'ws://') + '/api/v1/realtime';
  },

  auth: {
    register: '/api/v1/auth/register',
    login: '/api/v1/auth/login',
    refresh: '/api/v1/auth/refresh',
    logout: '/api/v1/auth/logout',
    logoutAll: '/api/v1/auth/logout-all',
  },

  sessions: {
    list: '/api/v1/sessions',
    active: '/api/v1/sessions/active',
    revoke: (sessionId: string) => `/api/v1/sessions/${encodeURIComponent(sessionId)}`,
  },

  users: {
    me: '/api/v1/users/me',
    byId: (id: string) => `/api/v1/users/${id}`,
  },

  locations: {
    update: '/api/v1/locations',
    stream: '/api/v1/locations/stream',
    me: '/api/v1/locations/me',
    nearbyResponders: '/api/v1/locations/responders/nearby',
    availability: '/api/v1/responders/availability',
  },

  incidents: {
    create: '/api/v1/incidents',
    my: '/api/v1/incidents/my',
    interventions: '/api/v1/incidents/interventions',
    nearby: '/api/v1/incidents/nearby',
    inZone: '/api/v1/incidents/in-zone',
    byId: (id: string) => `/api/v1/incidents/${id}`,
    responders: (id: string) => `/api/v1/incidents/${id}/responders`,
    tracking: (id: string) => `/api/v1/incidents/${id}/tracking`,
    accept: (id: string) => `/api/v1/incidents/${id}/accept`,
    decline: (id: string) => `/api/v1/incidents/${id}/decline`,
    responderStatus: (id: string) => `/api/v1/incidents/${id}/responders/status`,
    resolve: (id: string) => `/api/v1/incidents/${id}/resolve`,
    cancel: (id: string) => `/api/v1/incidents/${id}/cancel`,
  },

  rescueZones: {
    list: '/api/v1/rescue-zones',
    create: '/api/v1/rescue-zones',
    byId: (id: string) => `/api/v1/rescue-zones/${id}`,
    update: (id: string) => `/api/v1/rescue-zones/${id}`,
    deactivate: (id: string) => `/api/v1/rescue-zones/${id}/deactivate`,
    activate: (id: string) => `/api/v1/rescue-zones/${id}/activate`,
    containing: '/api/v1/rescue-zones/containing',
    intersecting: '/api/v1/rescue-zones/intersecting',
  },

  admin: {
    stats: '/api/v1/admin/users/stats',
    users: '/api/v1/admin/users',
    updateRoles: (userId: string) => `/api/v1/admin/users/${userId}/roles`,
    suspend: (userId: string) => `/api/v1/admin/users/${userId}/suspend`,
    reactivate: (userId: string) => `/api/v1/admin/users/${userId}/reactivate`,
    ban: (userId: string) => `/api/v1/admin/users/${userId}/ban`,
  },

  notifications: {
    devices: '/api/v1/notifications/devices',
    deleteDevice: (deviceId: string) =>
      `/api/v1/notifications/devices/${encodeURIComponent(deviceId)}`,
    preferences: '/api/v1/notifications/preferences',
    my: '/api/v1/notifications/my',
  },
} as const;

export default ENDPOINT;
