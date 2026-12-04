export const APP_ROUTES = {
  // =========================
  // AUTH STACK
  // =========================
  auth: {
    stack: "AuthStack",
    welcome: "welcome",
    login: "login",
    register: "register",
  },

  // =========================
  // APP TAB & SCREENS
  // =========================
  main: {
    stack: "AppTab",
    home: "home",
    map: "map",
    incidents: "incidents",
    alerts: "alerts",
    profile: "profile",
    admin: "admin",
  },

  // =========================
  // ADMIN STACK
  // =========================
  admin: {
    stack: "AdminStack",
    dashboard: "AdminDashboard",
    users: "AdminUsers",
    simulation: "AdminSimulation",
  },
} as const;
