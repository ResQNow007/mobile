// ================================
// 1. Statuts globaux (communs)
// ================================
export enum ApiStatus {
  INVALID_DATA = "INVALID_DATA",
  RATE_LIMIT_EXCEEDED = "RATE_LIMIT_EXCEEDED",
  INTERNAL_ERROR = "INTERNAL_ERROR",
  UNAUTHORIZED = "UNAUTHORIZED",
  FORBIDDEN = "FORBIDDEN",
}

// ================================
// 2. Auth
// ================================
export enum AuthStatus {
  OTP_SENT_SUCCESS = "OTP_SENT_SUCCESS",
  OTP_RESENT_SUCCESS = "OTP_RESENT_SUCCESS",
  INVALID_OTP = "INVALID_OTP",
  OTP_VALIDATED_SUCCESS = "OTP_VALIDATED_SUCCESS",
  ANONYMOUS_LOGIN_SUCCESS = "ANONYMOUS_LOGIN_SUCCESS",
  INVALID_GOOGLE_TOKEN = "INVALID_GOOGLE_TOKEN",
  AUTH_PROVIDER_MISMATCH = "AUTH_PROVIDER_MISMATCH",
  GOOGLE_LOGIN_SUCCESS = "GOOGLE_LOGIN_SUCCESS",
  USER_PROFILE_FETCHED = "USER_PROFILE_FETCHED",
}

// ================================
// 3. User
// ================================
export enum UserStatus {
  USER_CREATED = "USER_CREATED",
  USER_NOT_FOUND = "USER_NOT_FOUND",
  USER_FOUND = "USER_FOUND",
  USERS_EMPTY = "USERS_EMPTY",
  USERS_FETCH_FAILED = "USERS_FETCH_FAILED",
  USER_UPDATED = "USER_UPDATED",
  USER_DELETED = "USER_DELETED",
  EMAIL_ALREADY_EXISTS = "EMAIL_ALREADY_EXISTS",
}

// ================================
// 4. Permissions
// ================================
export enum PermissionStatus {
  PERMISSIONS_FETCHED = "PERMISSIONS_FETCHED",
}

// ================================
// 5. Type global (union)
// ================================
export type BackendStatus =
  | ApiStatus
  | AuthStatus
  | UserStatus
  | PermissionStatus;

// ================================
// 6. Mapping des messages
// ================================
export const statusMessages: Record<BackendStatus, string> = {
  // Api
  INVALID_DATA: "Données invalides",
  RATE_LIMIT_EXCEEDED: "Trop de requêtes",
  INTERNAL_ERROR: "Erreur serveur",
  UNAUTHORIZED: "Non autorisé",
  FORBIDDEN: "Accès interdit",

  // Auth
  OTP_SENT_SUCCESS: "OTP envoyé",
  OTP_RESENT_SUCCESS: "OTP renvoyé",
  INVALID_OTP: "OTP invalide",
  OTP_VALIDATED_SUCCESS: "OTP validé",
  ANONYMOUS_LOGIN_SUCCESS: "Connexion anonyme réussie",
  INVALID_GOOGLE_TOKEN: "Token Google invalide",
  AUTH_PROVIDER_MISMATCH: "Provider incorrect",
  GOOGLE_LOGIN_SUCCESS: "Connexion Google réussie",
  USER_PROFILE_FETCHED: "Profil récupéré",

  // User
  USER_CREATED: "Utilisateur créé",
  USER_NOT_FOUND: "Utilisateur introuvable",
  USER_FOUND: "Utilisateur trouvé",
  USERS_EMPTY: "Aucun utilisateur",
  USERS_FETCH_FAILED: "Erreur récupération utilisateurs",
  USER_UPDATED: "Utilisateur modifié",
  USER_DELETED: "Utilisateur supprimé",
  EMAIL_ALREADY_EXISTS: "Email déjà utilisé",

  // Permissions
  PERMISSIONS_FETCHED: "Permissions récupérées",
};

// ================================
// 7. Helper de validation (safe)
// ================================
export function isValidStatus(status: string): status is BackendStatus {
  return (Object.keys(statusMessages) as BackendStatus[]).includes(
    status as BackendStatus
  );
}

// ================================
// 8. Exemple d’utilisation
// ================================
function handleStatus(status: string) {
  if (!isValidStatus(status)) {
    console.log("Statut inconnu :", status);
    return;
  }

  // ici TS sait que status est BackendStatus
  console.log(statusMessages[status]);

  if (status === ApiStatus.UNAUTHORIZED) {
    // logout user
  }

  if (status === AuthStatus.OTP_SENT_SUCCESS) {
    // afficher UI OTP
  }
}