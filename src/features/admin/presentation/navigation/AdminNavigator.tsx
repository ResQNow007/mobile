import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { APP_ROUTES } from '@/src/core/constants/appRoutes';
import AdminScreen from '../screens/AdminScreen';
import UserManagementScreen from '../screens/UserManagementScreen';
import SimulationScreen from '@/src/features/simulation/presentation/screens/SimulationScreen';

const Stack = createNativeStackNavigator();

export default function AdminNavigator() {
  return (
    <Stack.Navigator
      initialRouteName={APP_ROUTES.admin.dashboard}
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen
        name={APP_ROUTES.admin.dashboard}
        component={AdminScreen}
      />
      <Stack.Screen
        name={APP_ROUTES.admin.users}
        component={UserManagementScreen}
      />
      <Stack.Screen
        name={APP_ROUTES.admin.simulation}
        component={SimulationScreen}
      />
    </Stack.Navigator>
  );
}
