import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_ROUTES } from '@/src/core/constants/appRoutes';
import { useAppSelector } from '@/src/core/redux/hooks';
import HomeScreen from '@/src/features/home/presentation/screens/HomeScreen';
import MapScreen from '@/src/features/map/presentation/screens/MapScreen';
import IncidentsScreen from '@/src/features/incidents/presentation/screens/IncidentsScreen';
import ProfileScreen from '@/src/features/profile/presentation/screens/ProfileScreen';
import AdminNavigator from '@/src/features/admin/presentation/navigation/AdminNavigator';

const Tab = createBottomTabNavigator();

const COLORS = {
  ink: '#16181D',
  inactive: '#737B8A',
  line: '#E6E8EC',
  pill: '#F3F4F6',
};

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * Options communes à chaque onglet : icône pleine + pastille grise quand
 * l'onglet est actif, icône contour sinon, et libellé plus marqué si actif.
 */
const tabOptions = (label: string, outline: IconName, filled: IconName) => ({
  tabBarLabel: ({ color, focused }: { color: string; focused: boolean }) => (
    <Text
      style={[styles.label, { color, fontWeight: focused ? '700' : '500' }]}
      numberOfLines={1}
    >
      {label}
    </Text>
  ),
  tabBarIcon: ({ color, focused }: { color: string; focused: boolean }) => (
    <View style={[styles.pill, focused && styles.pillActive]}>
      <Ionicons name={focused ? filled : outline} size={22} color={color} />
    </View>
  ),
});

export default function AppTab() {
  const user = useAppSelector((state) => state.auth.user);
  const isAdmin = user?.roles?.some((r) => r.toUpperCase() === 'ADMIN');
  const insets = useSafeAreaInsets();

  const bottomInset = Math.max(insets.bottom, 8);

  return (
    <Tab.Navigator
      initialRouteName={APP_ROUTES.main.home}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: COLORS.ink,
        tabBarInactiveTintColor: COLORS.inactive,
        tabBarStyle: [
          styles.tabBar,
          { height: 60 + bottomInset, paddingBottom: bottomInset },
        ],
        tabBarItemStyle: styles.tabBarItem,
      }}
    >
      <Tab.Screen
        name={APP_ROUTES.main.home}
        component={HomeScreen}
        options={tabOptions('Accueil', 'home-outline', 'home')}
      />
      <Tab.Screen
        name={APP_ROUTES.main.map}
        component={MapScreen}
        options={tabOptions('Carte', 'map-outline', 'map')}
      />
      <Tab.Screen
        name={APP_ROUTES.main.incidents}
        component={IncidentsScreen}
        options={tabOptions('Incidents', 'warning-outline', 'warning')}
      />
      {isAdmin ? (
        <Tab.Screen
          name={APP_ROUTES.main.admin}
          component={AdminNavigator}
          options={tabOptions('Admin', 'shield-checkmark-outline', 'shield-checkmark')}
        />
      ) : null}
      <Tab.Screen
        name={APP_ROUTES.main.profile}
        component={ProfileScreen}
        options={tabOptions('Profil', 'person-outline', 'person')}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  // Barre plate : un simple trait fin, sans ombre
  tabBar: {
    backgroundColor: '#FFFFFF',
    borderTopColor: COLORS.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    elevation: 0,
    shadowOpacity: 0,
  },
  tabBarItem: {
    paddingVertical: 0,
  },
  pill: {
    width: 56,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: COLORS.pill,
  },
  label: {
    marginTop: 2,
    fontSize: 12,
  },
});