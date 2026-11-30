import { useEffect, useState } from "react";
import AuthApis from "../apis/AuthApis";
import { UserProfileData } from "../models/UserProfile";
import { useAppDispatch, useAppSelector } from "@/src/core/redux/hooks";
import { setUser } from "../presentation/redux/slicer";

export const useMe = () => {
  const reduxUser = useAppSelector((state) => state.auth.user);
  const [user, setLocalUser] = useState<UserProfileData | null>(reduxUser);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dispatch = useAppDispatch();

  const fetchUser = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await AuthApis.getMe();
      setLocalUser(data);
      dispatch(setUser(data));
      return data;
    } catch (err: any) {
      setError(err.message || "Impossible de récupérer les informations du profil");
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!reduxUser) {
      fetchUser();
    } else {
      setLocalUser(reduxUser);
    }
  }, [reduxUser]);

  return {
    user: user || reduxUser,
    isLoading,
    error,
    refetch: fetchUser,
  };
};

export default useMe;
