import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator, FlatList, Pressable, Text, TextInput, View,
} from 'react-native';

import {
  Avatar, Card, EmptyState, GreenHeader, RoundIcon, Screen,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import * as Api from '../services/ApiService';
import { colors, radius, type } from '../theme';
import { validateSearch } from '../utils/validators';

export default function SearchCityScreen({ navigation }) {
  const {
    token, user, ui, updateUser,
  } = useAuth();
  const [q, setQ] = useState('');
  const [state, setState] = useState({ loading: false, error: null, result: null });

  const search = async (text) => {
    if (validateSearch(text, ui)) {
      setState({ loading: false, error: null, result: null });
      return;
    }
    setState({ loading: true, error: null, result: null });
    try {
      const result = await Api.searchCities(token, text, ui);
      setState({ loading: false, error: null, result });
    } catch (e) {
      setState({ loading: false, error: e.message, result: null });
    }
  };

  // Kota yang dibuka disimpan sebagai default_city; gagal menyimpan tidak menahan navigasi.
  const openCity = (city) => {
    navigation.navigate('Phrasebook', { city });
    Api.updatePreferences(token, { default_city: city.code })
      .then((prefs) => updateUser({ ...user, preferences: prefs }))
      .catch(() => {});
  };

  const items = state.result?.items || [];
  const idle = !state.loading && !state.error && !state.result;

  return (
    <Screen>
      <GreenHeader style={{ paddingBottom: 34 }}>
        <Text style={[type.headerSub, { marginBottom: 2 }]}>
          {t(ui, 'halo')}, {(user?.name || '').split(' ')[0]}
        </Text>
        <Text style={[type.headerTitle, { fontSize: 26, marginBottom: 18 }]}>
          {t(ui, 'mauKeMana')}
        </Text>

        <View style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.card,
          borderRadius: radius.md,
          paddingHorizontal: 16,
          gap: 10,
        }}
        >
          <Ionicons name="search" size={20} color={colors.green600} />
          <TextInput
            value={q}
            onChangeText={(text) => { setQ(text); search(text); }}
            placeholder={t(ui, 'cariHint')}
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            maxLength={60}
            style={{
              flex: 1, minHeight: 52, fontSize: 15, color: colors.ink,
            }}
          />
          {q ? (
            <Pressable
              onPress={() => { setQ(''); setState({ loading: false, error: null, result: null }); }}
              accessibilityRole="button"
              hitSlop={10}
            >
              <Ionicons name="close" size={20} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </GreenHeader>

      {state.loading ? (
        <View style={{ paddingVertical: 32, alignItems: 'center' }}>
          <ActivityIndicator color={colors.green500} />
        </View>
      ) : null}

      {/* Jaringan gagal: beda dari kota yang memang tidak ada. */}
      {state.error ? (
        <View style={{ padding: 22 }}>
          <Card style={{ backgroundColor: colors.dangerBg, borderColor: colors.dangerBg }}>
            <Text style={{ color: colors.danger, fontSize: 13 }}>{state.error}</Text>
            <Pressable onPress={() => search(q)} accessibilityRole="button" style={{ marginTop: 8 }}>
              <Text style={{ color: colors.green600, fontWeight: '700', fontSize: 13 }}>
                {t(ui, 'cobaLagi')}
              </Text>
            </Pressable>
          </Card>
        </View>
      ) : null}

      {/* Pesan apa adanya dari server: "Maaf, kota yang Anda cari tidak ada di database." */}
      {state.result?.notFound ? (
        <View style={{ flex: 1 }}>
          <EmptyState
            icon={(
              <RoundIcon>
                <Ionicons name="search" size={38} color={colors.green600} />
              </RoundIcon>
            )}
            title={state.result.message}
          />
        </View>
      ) : null}

      {idle ? (
        <View style={{ flex: 1 }}>
          <EmptyState
            icon={(
              <RoundIcon>
                <Ionicons name="search" size={38} color={colors.green600} />
              </RoundIcon>
            )}
            title={t(ui, 'mulaiCari')}
          />
        </View>
      ) : null}

      <FlatList
        data={items}
        keyExtractor={(c) => c.code}
        contentContainerStyle={{ padding: 22, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => openCity(item)}>
            <Card style={{
              flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16,
            }}
            >
              <Avatar name={item.name} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={[type.section, { fontSize: 17 }]}>{item.name}</Text>
                <Text style={type.small}>
                  {item.type === 'kota' ? t(ui, 'kota') : t(ui, 'kabupaten')} · {item.province?.name}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </Card>
          </Pressable>
        )}
      />
    </Screen>
  );
}
