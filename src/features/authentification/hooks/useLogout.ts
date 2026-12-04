import { useState } from "react";
import AuthBootstrapService from "../services/AuthBoostrapService";

export const useLogout = () => {
  const [isLoading, setIsLoading] = useState(false);

  const handleLogout = async () => {
    setIsLoading(true);
    try {
      await AuthBootstrapService.performLogout();
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogoutAll = async () => {
    setIsLoading(true);
    try {
      await AuthBootstrapService.performLogoutAll();
    } finally {
      setIsLoading(false);
    }
  };

  return {
    logout: handleLogout,
    logoutAll: handleLogoutAll,
    isLoading,
  };
};

export default useLogout;
