import React, { useState } from 'react';
import {
  ActivityIndicator, FlatList, Pressable, Text, TextInput, View,
} from 'react-native';

import { Avatar, Card, EmptyState, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import * as Api from '../services/ApiService';
import { colors, radius, type } from '../theme';
import { validateSearch } from '../utils/validators';

export default function SearchCityScreen({ navigation }) {
  const {
    token, user, ui, updateUser,
  } = useAuth();
  const [q, setQ] = useState('');
  const [state, setState] = useState({ loading: false, error: null, result: null });

  // Kota yang dibuka disimpan sebagai default_city, supaya tab Panduan punya destinasi.
  // Gagal menyimpan tidak boleh menahan navigasi.
  const openCity = (city) => {
    navigation.navigate('Phrasebook', { city });
    Api.updatePreferences(token, { default_city: city.code })
      .then((prefs) => updateUser({ ...user, preferences: prefs }))
      .catch(() => {});
  };

  const search = async (text) => {
    const problem = validateSearch(text);
    if (problem) {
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

  const clear = () => {
    setQ('');
    setState({ loading: false, error: null, result: null });
  };

  const items = state.result?.items || [];

  return (
    <Screen style={{ padding: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <Avatar name={user?.name} />
        <View style={{ flex: 1 }}>
          <Text style={type.section}>Halo, {(user?.name || '').split(' ')[0] || 'teman'}</Text>
          <Text style={type.small}>Mau ke kota mana?</Text>
        </View>
      </View>

      <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radius.md,
        paddingHorizontal: 14,
      }}
      >
        <TextInput
          value={q}
          onChangeText={(t) => { setQ(t); search(t); }}
          placeholder="Cari kota atau kabupaten"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          maxLength={60}
          style={{ flex: 1, minHeight: 50, fontSize: 15, color: colors.text }}
        />
        {q ? (
          <Pressable onPress={clear} accessibilityRole="button" hitSlop={10}>
            <Text style={{ color: colors.muted, fontSize: 18 }}>✕</Text>
          </Pressable>
        ) : null}
      </View>

      {state.loading ? (
        <View style={{ paddingVertical: 28, alignItems: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}

      {/* Kegagalan jaringan: beda dari kota yang memang tidak ada. */}
      {state.error ? (
        <Card style={{ marginTop: 16, backgroundColor: colors.errorSoft, borderColor: colors.errorSoft }}>
          <Text style={{ color: colors.error, fontSize: 13 }}>{state.error}</Text>
          <Pressable onPress={() => search(q)} accessibilityRole="button" style={{ marginTop: 8 }}>
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>Coba lagi</Text>
          </Pressable>
        </Card>
      ) : null}

      {/* Pesan dari backend, mis. "Maaf, kota yang Anda cari tidak ada di database." */}
      {state.result?.notFound ? (
        <View style={{ paddingVertical: 36, paddingHorizontal: 12 }}>
          <Text style={[type.body, { textAlign: 'center', color: colors.muted }]}>
            {state.result.message}
          </Text>
        </View>
      ) : null}

      {!state.loading && !state.error && !state.result ? (
        <View style={{ flex: 1 }}>
          <EmptyState
            title="Mulai dari nama kota"
            message="Ketik nama kota atau kabupaten, lalu pilih untuk melihat frasa bahasa daerahnya."
          />
        </View>
      ) : null}

      <FlatList
        data={items}
        keyExtractor={(c) => c.code}
        contentContainerStyle={{ paddingTop: 16, gap: 10 }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => openCity(item)}
          >
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={item.name} size={38} />
              <View style={{ flex: 1 }}>
                <Text style={[type.body, { fontWeight: '700' }]}>{item.name}</Text>
                <Text style={type.small}>
                  {item.type === 'kota' ? 'Kota' : 'Kabupaten'} · {item.province?.name}
                </Text>
              </View>
              <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>
            </Card>
          </Pressable>
        )}
      />
    </Screen>
  );
}
