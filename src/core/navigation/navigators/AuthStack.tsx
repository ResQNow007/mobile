import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { APP_ROUTES } from "../../constants/appRoutes";
import WelcomeScreen from "../../../features/authentification/presentation/screens/Welcome";
import LoginScreen from "../../../features/authentification/presentation/screens/LoginScreen";
import RegisterScreen from "../../../features/authentification/presentation/screens/RegisterScreen";

const Stack = createNativeStackNavigator();

export default function AuthStack() {
  return (
    <Stack.Navigator
      initialRouteName={APP_ROUTES.auth.welcome}
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
      }}
    >
      <Stack.Screen
        name={APP_ROUTES.auth.welcome}
        component={WelcomeScreen}
      />
      <Stack.Screen
        name={APP_ROUTES.auth.login}
        component={LoginScreen}
      />
      <Stack.Screen
        name={APP_ROUTES.auth.register}
        component={RegisterScreen}
      />
    </Stack.Navigator>
  );
}
