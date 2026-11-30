export interface AdminStats {
  totalUsers: number;
  regularUsers: number;
  responders: number;
  admins: number;
}

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED';

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  accountStatus: AccountStatus;
  authProvider: string;
  roles: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateUserRolesPayload {
  roles: string[];
}

export interface SuspendUserPayload {
  suspendedUntil?: string;
  reason?: string;
}
