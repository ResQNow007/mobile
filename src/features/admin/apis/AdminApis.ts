import apiClient from '@/src/core/services/ApiCLient';
import ENDPOINT from '@/src/core/constants/endpoints';
import { AdminStats, AdminUser, SuspendUserPayload } from '../models/AdminModels';

export class AdminApis {
  static async getStats(): Promise<AdminStats> {
    const response = await apiClient.get<AdminStats>(ENDPOINT.admin.stats);
    return response.data;
  }

  static async getAllUsers(): Promise<AdminUser[]> {
    const response = await apiClient.get<AdminUser[]>(ENDPOINT.admin.users);
    return response.data;
  }

  static async updateUserRoles(userId: string, roles: string[]): Promise<AdminUser> {
    const response = await apiClient.put<AdminUser>(
      ENDPOINT.admin.updateRoles(userId),
      { roles }
    );
    return response.data;
  }

  static async suspendUser(userId: string, payload?: SuspendUserPayload): Promise<void> {
    await apiClient.patch(ENDPOINT.admin.suspend(userId), payload || {});
  }

  static async reactivateUser(userId: string): Promise<void> {
    await apiClient.patch(ENDPOINT.admin.reactivate(userId));
  }

  static async banUser(userId: string): Promise<void> {
    await apiClient.patch(ENDPOINT.admin.ban(userId));
  }
}
