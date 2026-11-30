import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { UserProfileData } from "../../models/UserProfile";

export interface AuthState {
  isBootstrapping: boolean;
  isAuthenticated: boolean;
  user: UserProfileData | null;
}

const initialState: AuthState = {
  isAuthenticated: false,
  isBootstrapping: true,
  user: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setUser: (state, action: PayloadAction<UserProfileData | null>) => {
      state.user = action.payload;
    },
    login: (state, action: PayloadAction<UserProfileData>) => {
      state.isAuthenticated = true;
      state.user = action.payload;
      state.isBootstrapping = false;
    },
    logout: (state) => {
      state.isAuthenticated = false;
      state.user = null;
      state.isBootstrapping = false;
    },
    setBootstrapping: (state, action: PayloadAction<boolean>) => {
      state.isBootstrapping = action.payload;
    },
  },
});

export const { login, logout, setUser, setBootstrapping } = authSlice.actions;

export default authSlice.reducer;
