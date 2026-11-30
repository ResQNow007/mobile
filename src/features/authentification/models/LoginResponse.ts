import { UserProfileData } from "./UserProfile";

export interface TokenData {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

export interface AuthResponse {
  tokens: TokenData;
  user: UserProfileData;
}
