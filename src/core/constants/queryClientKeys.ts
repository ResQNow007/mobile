/**
 * React Query Key Factory
 * Centralized management of all query cache keys
 */

export const queryClientKeys = {
  // User queries
  user: {
    all: ["user"] as const,
    me: ["user", "me"] as const,
    profile: (userId: string) => ["user", "profile", userId] as const,
  },

  // Add more domains as needed
  // Example:
  // campaigns: {
  //   all: ["campaigns"] as const,
  //   list: ["campaigns", "list"] as const,
  //   detail: (id: string) => ["campaigns", "detail", id] as const,
  // },
};
