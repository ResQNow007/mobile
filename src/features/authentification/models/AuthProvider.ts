export enum AuthProvider {
  EMAIL_PASSWORD = "EMAIL_PASSWORD",
  GOOGLE = "GOOGLE",
  FACEBOOK = "FACEBOOK",
  APPLE = "APPLE",
}

export const authProviderLabels: Record<AuthProvider, string> = {
  [AuthProvider.EMAIL_PASSWORD]: "E-mail et Mot de passe",
  [AuthProvider.GOOGLE]: "Google",
  [AuthProvider.FACEBOOK]: "Facebook",
  [AuthProvider.APPLE]: "Apple",
};
