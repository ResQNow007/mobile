export interface UserProfileData {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  accountStatus?: string;
  authProvider?: string;
  roles?: string[];
  permissions?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export default class UserProfile {
  public readonly id: string;
  public fullName: string;
  public email: string;
  public phoneNumber?: string;
  public accountStatus: string;
  public authProvider: string;
  public roles: string[];
  public permissions: string[];
  public createdAt?: string;
  public updatedAt?: string;

  constructor(data: UserProfileData) {
    this.id = data.id;
    this.fullName = data.fullName || "";
    this.email = data.email || "";
    this.phoneNumber = data.phoneNumber;
    this.accountStatus = data.accountStatus || "ACTIVE";
    this.authProvider = data.authProvider || "EMAIL_PASSWORD";
    this.roles = data.roles || ["USER"];
    this.permissions = data.permissions || [];
    this.createdAt = data.createdAt;
    this.updatedAt = data.updatedAt;
  }

  static fromJSON(json: any): UserProfile {
    return new UserProfile({
      id: json.id,
      fullName: json.fullName,
      email: json.email,
      phoneNumber: json.phoneNumber,
      accountStatus: json.accountStatus,
      authProvider: json.authProvider,
      roles: Array.isArray(json.roles) ? json.roles : [],
      permissions: Array.isArray(json.permissions) ? json.permissions : [],
      createdAt: json.createdAt,
      updatedAt: json.updatedAt,
    });
  }

  toJSON(): UserProfileData {
    return {
      id: this.id,
      fullName: this.fullName,
      email: this.email,
      phoneNumber: this.phoneNumber,
      accountStatus: this.accountStatus,
      authProvider: this.authProvider,
      roles: this.roles,
      permissions: this.permissions,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
