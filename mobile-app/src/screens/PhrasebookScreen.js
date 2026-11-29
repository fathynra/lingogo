import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import {
  Button, Card, Chip, EmptyState, ErrorState, Loading, Screen,
} from '../components/ui';
import { useAsync } from '../components/useAsync';
import { useAuth } from '../context/AuthContext';
import * as Api from '../services/ApiService';
import { colors, type } from '../theme';

export default function PhrasebookScreen({ route, navigation }) {
  const { city } = route.params;
  const { token, ui, pron } = useAuth();
  const [lang, setLang] = useState(null);           // null = bahasa utama kota
  const [open, setOpen] = useState(null);           // kategori yang terbuka

  const { loading, error, data, reload } = useAsync(
    () => Api.getCityPhrasebook(token, city.code, { lang, ui, pron }),
    [city.code, lang, ui, pron]
  );

  if (loading && !data) return <Screen><Loading label="Memuat frasa..." /></Screen>;
  if (error) return <Screen><ErrorState message={error} onRetry={reload} /></Screen>;

  const categories = data?.categories || [];
  const available = data?.available_languages || [];

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <View>
          <Text style={type.title}>{city.name}</Text>
          <Text style={type.small}>
            {city.type === 'kota' ? 'Kota' : 'Kabupaten'} · {city.province?.name}
          </Text>
        </View>

        {available.length > 1 ? (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {available.map((l) => (
              <Chip
                key={l.code}
                label={l.name}
                active={(lang || data?.language?.code) === l.code}
                onPress={() => setLang(l.code)}
              />
            ))}
          </View>
        ) : null}

        {data?.language?.is_approximate ? (
          <Card style={{ backgroundColor: colors.warnSoft, borderColor: colors.warnSoft }}>
            <Text style={type.small}>
              Frasa ditampilkan dalam bahasa terdekat yang tersedia.
            </Text>
          </Card>
        ) : null}

        {categories.length === 0 ? (
          <EmptyState title="Belum ada frasa" message="Bahasa ini belum punya frasa di database." />
        ) : null}

        {categories.map((cat) => {
          const expanded = open === cat.code;
          return (
            <Card key={cat.code} style={{ padding: 0, overflow: 'hidden' }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setOpen(expanded ? null : cat.code)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 14,
                }}
              >
                <Text style={type.section}>{cat.name}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Text style={type.small}>{cat.phrase_count}</Text>
                  <Text style={{ color: colors.muted }}>{expanded ? '▲' : '▼'}</Text>
                </View>
              </Pressable>

              {expanded ? (
                <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 14 }}>
                  {(cat.phrases || []).map((p) => (
                    <View
                      key={p.key}
                      style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}
                    >
                      <Text style={type.phrase}>{p.text}</Text>
                      {p.pronunciation?.guide
                        ? <Text style={type.pron}>{p.pronunciation.guide}</Text>
                        : null}
                      <Text style={[type.meaning, { marginTop: 4 }]}>{p.meaning?.text}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>
          );
        })}

        <Button
          title="Lihat panduan destinasi"
          secondary
          onPress={() => navigation.navigate('Guide', { city })}
        />
      </ScrollView>
    </Screen>
  );
}
