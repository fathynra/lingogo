import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { View } from 'react-native';

import { Loading, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import ClassScreen from '../screens/ClassScreen';
import LandingScreen from '../screens/LandingScreen';
import LearnScreen from '../screens/LearnScreen';
import LoginScreen from '../screens/LoginScreen';
import PhrasebookScreen from '../screens/PhrasebookScreen';
import RegisterScreen from '../screens/RegisterScreen';
import SearchCityScreen from '../screens/SearchCityScreen';
import SettingsScreen from '../screens/SettingsScreen';
import { colors } from '../theme';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Tiap layar menggambar kepala hijaunya sendiri, jadi header bawaan dimatikan.
const bare = { headerShown: false };

/** Ikon tab dalam lingkaran, seperti di Figma. */
function TabIcon({ name, focused }) {
  return (
    <View style={{
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: focused ? colors.green600 : colors.segment,
    }}
    >
      <Ionicons name={name} size={16} color={focused ? colors.onGreen : colors.muted} />
    </View>
  );
}

// Stack di dalam tab Cari: hasil pencarian -> frasa kota -> lanjut belajar -> isi kelas.
function SearchStack() {
  return (
    <Stack.Navigator screenOptions={bare}>
      <Stack.Screen name="SearchCity" component={SearchCityScreen} />
      <Stack.Screen name="Phrasebook" component={PhrasebookScreen} />
      <Stack.Screen name="Learn" component={LearnScreen} />
      <Stack.Screen name="Class" component={ClassScreen} />
    </Stack.Navigator>
  );
}

// Tab Belajar juga perlu stack, supaya kelas bisa dibuka isinya.
function LearnStack() {
  return (
    <Stack.Navigator screenOptions={bare}>
      <Stack.Screen name="LearnHome" component={LearnScreen} />
      <Stack.Screen name="Class" component={ClassScreen} />
    </Stack.Navigator>
  );
}

function MainTabs() {
  const { ui } = useAuth();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        ...bare,
        tabBarActiveTintColor: colors.green600,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          height: 68,
          paddingTop: 8,
          paddingBottom: 10,
        },
        tabBarIcon: ({ focused }) => {
          const icon = route.name === 'Cari' ? 'search'
            : route.name === 'Belajar' ? 'book' : 'settings-sharp';
          return <TabIcon name={icon} focused={focused} />;
        },
      })}
    >
      <Tab.Screen
        name="Cari"
        component={SearchStack}
        options={{ tabBarLabel: t(ui, 'tabCari') }}
      />
      <Tab.Screen
        name="Belajar"
        component={LearnStack}
        options={{ tabBarLabel: t(ui, 'tabBelajar') }}
      />
      <Tab.Screen
        name="Pengaturan"
        component={SettingsScreen}
        options={{ tabBarLabel: t(ui, 'tabPengaturan') }}
      />
    </Tab.Navigator>
  );
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={bare}>
      <Stack.Screen name="Landing" component={LandingScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
    </Stack.Navigator>
  );
}

export default function AppNavigator() {
  const { session, restoring } = useAuth();

  // Sesi sedang dipulihkan: jangan berkedip ke layar Masuk.
  if (restoring) return <Screen><Loading /></Screen>;

  return (
    <NavigationContainer>
      {session ? <MainTabs /> : <AuthStack />}
    </NavigationContainer>
  );
}
