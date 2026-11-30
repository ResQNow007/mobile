import { useAppSelector } from "@/src/core/redux/hooks";

export const useAuth = () => {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const isBootstrapping = useAppSelector((state) => state.auth.isBootstrapping);
  const user = useAppSelector((state) => state.auth.user);

  return {
    isAuthenticated,
    isBootstrapping,
    user,
  };
};

export default useAuth;
