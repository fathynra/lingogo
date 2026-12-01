import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Pressable, ScrollView, Text, View,
} from 'react-native';

import {
  Card, EmptyState, ErrorState, GreenHeader, HeaderChip, Loading, Screen, SoftButton,
} from '../components/ui';
import TranslateBar from '../components/TranslateBar';
import { useAsync } from '../components/useAsync';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import * as Api from '../services/ApiService';
import {
  colors, dotColors, radius, type,
} from '../theme';

export default function PhrasebookScreen({ route, navigation }) {
  const { city } = route.params;
  const { token, ui, pron } = useAuth();
  const [lang, setLang] = useState(null);     // null = bahasa utama kota
  const [open, setOpen] = useState(null);     // kategori yang terbuka

  const {
    loading, error, data, reload,
  } = useAsync(
    () => Api.getCityPhrasebook(token, city.code, { lang, ui, pron }),
    [city.code, lang, ui, pron]
  );

  const header = (
    <GreenHeader style={{ paddingBottom: 20 }}>
      <Pressable
        onPress={() => navigation.goBack()}
        accessibilityRole="button"
        hitSlop={12}
        style={{ marginBottom: 14 }}
      >
        <Ionicons name="arrow-back" size={24} color={colors.onGreen} />
      </Pressable>
      <Text style={type.headerTitle}>{city.name}</Text>
      <Text style={type.headerSub}>
        {city.type === 'kota' ? t(ui, 'kota') : t(ui, 'kabupaten')} · {city.province?.name}
      </Text>
      {(data?.available_languages || []).length > 1 ? (
        <View style={{
          flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 14,
        }}
        >
          {data.available_languages.map((l) => (
            <HeaderChip
              key={l.code}
              label={l.name}
              active={(lang || data?.language?.code) === l.code}
              onPress={() => { setLang(l.code); setOpen(null); }}
            />
          ))}
        </View>
      ) : null}
    </GreenHeader>
  );

  if (loading && !data) {
    return <Screen>{header}<Loading label={t(ui, 'memuatFrasa')} /></Screen>;
  }
  if (error) {
    return (
      <Screen>
        {header}
        <ErrorState
          title={t(ui, 'gagalJudul')}
          message={error}
          retryLabel={t(ui, 'cobaLagi')}
          onRetry={reload}
        />
      </Screen>
    );
  }

  const categories = data?.categories || [];

  return (
    <Screen>
      {header}
      <ScrollView contentContainerStyle={{ padding: 22, gap: 12 }}>
        <TranslateBar language={data?.language} ui={ui} />

        {data?.language?.is_approximate ? (
          <Card style={{ backgroundColor: colors.mint, borderColor: colors.mintBorder }}>
            <Text style={type.small}>{t(ui, 'perkiraanBahasa')}</Text>
          </Card>
        ) : null}

        {categories.length === 0 ? (
          <EmptyState title={t(ui, 'belumAdaFrasa')} message={t(ui, 'belumAdaFrasaPesan')} />
        ) : null}

        {categories.map((cat, i) => {
          const expanded = open === cat.code;
          const dot = dotColors[i % dotColors.length];
          return (
            <View key={cat.code} style={{ gap: 12 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setOpen(expanded ? null : cat.code)}
              >
                <Card style={expanded
                  ? { backgroundColor: colors.mint, borderColor: colors.mintBorder }
                  : null}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{
                      width: 12, height: 12, borderRadius: 6, backgroundColor: dot,
                    }}
                    />
                    <Text style={[type.section, { flex: 1 }]}>{cat.name}</Text>
                    <Text style={type.small}>{cat.phrase_count}</Text>
                    <Ionicons
                      name={expanded ? 'caret-up' : 'caret-down'}
                      size={14}
                      color={expanded ? colors.green600 : colors.muted}
                    />
                  </View>
                </Card>
              </Pressable>

              {expanded ? (cat.phrases || []).map((p) => (
                <Card key={p.key} style={{ flexDirection: 'row', gap: 14, paddingVertical: 16 }}>
                  <View style={{
                    width: 4,
                    borderRadius: radius.pill,
                    backgroundColor: colors.green500,
                  }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={type.phrase}>{p.text}</Text>
                    {p.pronunciation?.guide
                      ? <Text style={[type.pron, { marginTop: 2 }]}>{p.pronunciation.guide}</Text>
                      : null}
                    <Text style={[type.meaning, { marginTop: 6 }]}>{p.meaning?.text}</Text>
                  </View>
                </Card>
              )) : null}
            </View>
          );
        })}

        <View style={{ marginTop: 10 }}>
          <SoftButton
            title={t(ui, 'lanjutBelajar')}
            onPress={() => navigation.navigate('Learn', { city })}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}
