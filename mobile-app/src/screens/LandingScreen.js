import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Image, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroButton, MAP_SRC, mapSize } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import { colors, gradient, type } from '../theme';

export default function LandingScreen({ navigation }) {
  const { ui } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  return (
    <LinearGradient
      colors={gradient.header}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={{ flex: 1 }}
    >
      {/* Peta di tengah bidang isi, di belakang logo — tidak tertutup tombol di bawah. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          bottom: 170,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Image source={MAP_SRC} resizeMode="contain" style={{ ...mapSize(width), opacity: 0.16 }} />
      </View>

      <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: insets.top }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <View style={{
            width: 96,
            height: 96,
            borderRadius: 48,
            backgroundColor: colors.card,
            borderWidth: 3,
            borderColor: colors.gold,
            alignItems: 'center',
            justifyContent: 'center',
          }}
          >
            <Text style={{ color: colors.green600, fontSize: 44, fontWeight: '800' }}>L</Text>
          </View>
          <Text style={type.hero}>LingoGo</Text>
          <Text style={type.headerSub}>{t(ui, 'tagline')}</Text>
        </View>

        <View style={{ gap: 12, paddingBottom: insets.bottom + 28 }}>
          <HeroButton title={t(ui, 'masuk')} onPress={() => navigation.navigate('Login')} />
          <HeroButton title={t(ui, 'daftar')} outline onPress={() => navigation.navigate('Register')} />
        </View>
      </View>
    </LinearGradient>
  );
}
