import { useState, useCallback } from 'react';
import { AdminApis } from '../apis/AdminApis';
import { AdminStats, AdminUser } from '../models/AdminModels';
import Toast from 'react-native-toast-message';

export function useAdmin() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [isLoadingStats, setIsLoadingStats] = useState<boolean>(false);
  const [isLoadingUsers, setIsLoadingUsers] = useState<boolean>(false);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  const fetchStats = useCallback(async () => {
    try {
      setIsLoadingStats(true);
      const data = await AdminApis.getStats();
      setStats(data);
      return data;
    } catch (err: any) {
      console.warn('[useAdmin] Error loading admin stats:', err);
      // Fallback calculation if stats API fails or has network delay
      return null;
    } finally {
      setIsLoadingStats(false);
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    try {
      setIsLoadingUsers(true);
      const data = await AdminApis.getAllUsers();
      setUsers(data);
      return data;
    } catch (err: any) {
      console.warn('[useAdmin] Error loading users:', err);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: err?.message || 'Impossible de récupérer la liste des utilisateurs',
      });
      return [];
    } finally {
      setIsLoadingUsers(false);
    }
  }, []);

  const updateUserRoles = useCallback(async (userId: string, roles: string[]) => {
    try {
      setIsUpdating(true);
      const updatedUser = await AdminApis.updateUserRoles(userId, roles);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? updatedUser : u))
      );
      Toast.show({
        type: 'success',
        text1: 'Rôles mis à jour',
        text2: `Les rôles de ${updatedUser.fullName || updatedUser.email} ont été actualisés.`,
      });
      // Refresh stats
      fetchStats();
      return updatedUser;
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Échec de mise à jour',
        text2: err?.message || 'Erreur lors de la modification des rôles.',
      });
      throw err;
    } finally {
      setIsUpdating(false);
    }
  }, [fetchStats]);

  const suspendUser = useCallback(async (userId: string, reason?: string) => {
    try {
      setIsUpdating(true);
      await AdminApis.suspendUser(userId, { reason });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, accountStatus: 'SUSPENDED' as const } : u
        )
      );
      Toast.show({
        type: 'success',
        text1: 'Utilisateur suspendu',
        text2: 'Le compte a été suspendu.',
      });
      fetchStats();
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: err?.message || 'Impossible de suspendre le compte.',
      });
      throw err;
    } finally {
      setIsUpdating(false);
    }
  }, [fetchStats]);

  const reactivateUser = useCallback(async (userId: string) => {
    try {
      setIsUpdating(true);
      await AdminApis.reactivateUser(userId);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, accountStatus: 'ACTIVE' as const } : u
        )
      );
      Toast.show({
        type: 'success',
        text1: 'Compte réactivé',
        text2: "L'utilisateur peut de nouveau se connecter.",
      });
      fetchStats();
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: err?.message || 'Impossible de réactiver le compte.',
      });
      throw err;
    } finally {
      setIsUpdating(false);
    }
  }, [fetchStats]);

  const banUser = useCallback(async (userId: string) => {
    try {
      setIsUpdating(true);
      await AdminApis.banUser(userId);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, accountStatus: 'BANNED' as const } : u
        )
      );
      Toast.show({
        type: 'success',
        text1: 'Utilisateur banni',
        text2: 'Le compte a été définitivement banni.',
      });
      fetchStats();
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: err?.message || 'Impossible de bannir le compte.',
      });
      throw err;
    } finally {
      setIsUpdating(false);
    }
  }, [fetchStats]);

  return {
    stats,
    users,
    isLoadingStats,
    isLoadingUsers,
    isUpdating,
    fetchStats,
    fetchUsers,
    updateUserRoles,
    suspendUser,
    reactivateUser,
    banUser,
  };
}
