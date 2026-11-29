import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import { Loading, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import GuideScreen from '../screens/GuideScreen';
import LandingScreen from '../screens/LandingScreen';
import LoginScreen from '../screens/LoginScreen';
import PhrasebookScreen from '../screens/PhrasebookScreen';
import RegisterScreen from '../screens/RegisterScreen';
import SearchCityScreen from '../screens/SearchCityScreen';
import SettingsScreen from '../screens/SettingsScreen';
import { colors } from '../theme';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const header = {
  headerStyle: { backgroundColor: colors.bg },
  headerTintColor: colors.text,
  headerTitleStyle: { fontWeight: '700' },
  headerShadowVisible: false,
};

// Stack di dalam tab Cari: hasil pencarian -> frasa kota -> panduan destinasi.
function SearchStack() {
  return (
    <Stack.Navigator screenOptions={header}>
      <Stack.Screen name="SearchCity" component={SearchCityScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Phrasebook" component={PhrasebookScreen} options={{ title: 'Frasa' }} />
      <Stack.Screen name="Guide" component={GuideScreen} options={{ title: 'Panduan destinasi' }} />
    </Stack.Navigator>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        ...header,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarIcon: ({ color, size }) => {
          const icon = route.name === 'Cari' ? 'search'
            : route.name === 'Panduan' ? 'compass' : 'settings';
          return <Ionicons name={icon} color={color} size={size} />;
        },
      })}
    >
      <Tab.Screen name="Cari" component={SearchStack} options={{ headerShown: false }} />
      <Tab.Screen name="Panduan" component={GuideScreen} options={{ title: 'Panduan destinasi' }} />
      <Tab.Screen name="Pengaturan" component={SettingsScreen} options={{ headerShown: false }} />
    </Tab.Navigator>
  );
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={header}>
      <Stack.Screen name="Landing" component={LandingScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Login" component={LoginScreen} options={{ title: '' }} />
      <Stack.Screen name="Register" component={RegisterScreen} options={{ title: '' }} />
    </Stack.Navigator>
  );
}

export default function AppNavigator() {
  const { session, restoring } = useAuth();

  // Sesi sedang dipulihkan dari penyimpanan: jangan berkedip ke layar Masuk.
  if (restoring) return <Screen><Loading /></Screen>;

  return (
    <NavigationContainer>
      {session ? <MainTabs /> : <AuthStack />}
    </NavigationContainer>
  );
}
