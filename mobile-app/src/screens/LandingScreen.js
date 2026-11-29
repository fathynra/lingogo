import React from 'react';
import { Text, View } from 'react-native';

import { Button, Screen } from '../components/ui';
import { colors, type } from '../theme';

export default function LandingScreen({ navigation }) {
  return (
    <Screen style={{ padding: 24, justifyContent: 'center', gap: 40 }}>
      <View style={{ alignItems: 'center', gap: 10 }}>
        <View style={{
          width: 88,
          height: 88,
          borderRadius: 24,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 44, fontWeight: '800' }}>L</Text>
        </View>
        <Text style={type.display}>LingoGo</Text>
        <Text style={type.small}>Bahasa daerah Nusantara</Text>
      </View>

      <View style={{ gap: 12 }}>
        <Button title="Masuk" onPress={() => navigation.navigate('Login')} />
        <Button title="Daftar" secondary onPress={() => navigation.navigate('Register')} />
      </View>
    </Screen>
  );
}
