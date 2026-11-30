import { useState } from "react";
import { useAppDispatch } from "@/src/core/redux/hooks";
import TokenStorageService from "@/src/core/services/TokenStorageService";
import AuthApis, { RegisterPayload } from "../apis/AuthApis";
import { login } from "../presentation/redux/slicer";
import { AuthResponse } from "../models/LoginResponse";

export const useRegister = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dispatch = useAppDispatch();

  const handleRegister = async (payload: RegisterPayload): Promise<AuthResponse | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await AuthApis.register(payload);

      // Save tokens securely
      await TokenStorageService.saveTokens(response.tokens);

      // Update Redux state
      dispatch(login(response.user));

      return response;
    } catch (err: any) {
      const message = err.message || "Échec de l'inscription. Veuillez vérifier les informations.";
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  return {
    register: handleRegister,
    isLoading,
    error,
    clearError: () => setError(null),
  };
};

export default useRegister;
