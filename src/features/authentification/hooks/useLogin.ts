import { useState } from "react";
import { useAppDispatch } from "@/src/core/redux/hooks";
import TokenStorageService from "@/src/core/services/TokenStorageService";
import AuthApis, { LoginPayload } from "../apis/AuthApis";
import { login } from "../presentation/redux/slicer";
import { AuthResponse } from "../models/LoginResponse";

export const useLogin = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dispatch = useAppDispatch();

  const handleLogin = async (payload: LoginPayload): Promise<AuthResponse | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await AuthApis.login(payload);

      // Save tokens securely
      await TokenStorageService.saveTokens(response.tokens);

      // Update Redux state
      dispatch(login(response.user));

      return response;
    } catch (err: any) {
      const message = err.message || "Échec de la connexion. Vérifiez vos identifiants.";
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  return {
    login: handleLogin,
    isLoading,
    error,
    clearError: () => setError(null),
  };
};

export default useLogin;
