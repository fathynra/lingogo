import React from 'react';
import { ScrollView, Text, View } from 'react-native';

import {
  Card, EmptyState, ErrorState, Loading, Screen, SourceNotice,
} from '../components/ui';
import { useAsync } from '../components/useAsync';
import { useAuth } from '../context/AuthContext';
import * as Api from '../services/ApiService';
import { colors, type } from '../theme';

const tahun = (item) => {
  if (item.year == null) return null;
  return item.year_end && item.year_end !== item.year
    ? `${item.year}–${item.year_end}`
    : String(item.year);
};

/** Satu seksi: judul, pemberitahuan sumber, lalu isi / keadaan kosong. */
function Section({ title, subtitle, source, onRetry, isEmpty, emptyTitle, emptyMessage, children }) {
  return (
    <View style={{ gap: 10 }}>
      <View>
        <Text style={type.section}>{title}</Text>
        {subtitle ? <Text style={type.small}>{subtitle}</Text> : null}
      </View>
      <SourceNotice source={source} onRetry={onRetry} />
      {source?.available === false ? null : isEmpty ? (
        <Card>
          <Text style={[type.body, { fontWeight: '700' }]}>{emptyTitle}</Text>
          <Text style={[type.small, { marginTop: 4 }]}>{emptyMessage}</Text>
        </Card>
      ) : children}
    </View>
  );
}

export default function GuideScreen({ route }) {
  const { token, user, ui } = useAuth();
  const cityCode = route?.params?.city?.code || user?.preferences?.default_city || null;

  const { loading, error, data, reload } = useAsync(
    () => (cityCode ? Api.getDestinationGuide(token, cityCode, ui) : Promise.resolve(null)),
    [cityCode, ui]
  );

  if (!cityCode) {
    return (
      <Screen>
        <EmptyState
          title="Belum ada destinasi"
          message="Pilih kota dulu di tab Cari, lalu panduan destinasinya muncul di sini."
        />
      </Screen>
    );
  }
  if (loading && !data) return <Screen><Loading label="Menyusun panduan destinasi..." /></Screen>;
  // Layar gagal penuh hanya untuk kegagalan API LingoGo sendiri.
  if (error) return <Screen><ErrorState message={error} onRetry={reload} /></Screen>;

  const dest = data?.destination;
  const heritage = data?.heritage;
  const courses = data?.courses;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 26 }}>
        <View>
          <Text style={type.title}>{dest?.city}</Text>
          <Text style={type.small}>
            {dest?.province}
            {dest?.primary_language ? ` · ${dest.primary_language.name}` : ''}
          </Text>
        </View>

        <Section
          title="Jejak sejarah"
          subtitle="Dari TheHistoryOfIndonesia"
          source={heritage?.source}
          onRetry={reload}
          isEmpty={(heritage?.items || []).length === 0}
          emptyTitle="Belum ada catatan sejarah"
          emptyMessage="Destinasi ini belum punya peristiwa atau tokoh di basis data mereka."
        >
          <View style={{ gap: 10 }}>
            {(heritage?.items || []).map((item) => (
              <Card key={item.id} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <Text style={[type.body, { fontWeight: '700', flex: 1 }]}>{item.name}</Text>
                  {tahun(item) ? <Text style={type.pron}>{tahun(item)}</Text> : null}
                </View>
                <Text style={type.small}>
                  {item.kind === 'figure' ? 'Tokoh' : 'Peristiwa'}
                  {item.location ? ` · ${item.location}` : ''}
                </Text>
                {item.description
                  ? <Text style={[type.meaning, { marginTop: 4 }]}>{item.description}</Text>
                  : null}
              </Card>
            ))}
          </View>
        </Section>

        <Section
          title="Belajar lebih lanjut"
          subtitle="Kelas dari Edvanta"
          source={courses?.source}
          onRetry={reload}
          isEmpty={(courses?.items || []).length === 0}
          emptyTitle="Belum ada kelas"
          emptyMessage="Belum ada kelas yang bisa diambil untuk destinasi ini."
        >
          <View style={{ gap: 10 }}>
            {(courses?.items || []).map((c) => (
              <Card key={c.id} style={{ gap: 4 }}>
                <Text style={[type.body, { fontWeight: '700' }]}>{c.title}</Text>
                <Text style={type.small}>
                  {c.category || 'Umum'}
                  {c.matched ? ' · sesuai destinasi' : ''}
                </Text>
                {c.description
                  ? <Text style={type.meaning} numberOfLines={3}>{c.description}</Text>
                  : null}
              </Card>
            ))}
          </View>
        </Section>

        <Text style={[type.small, { textAlign: 'center', color: colors.muted }]}>
          {data?.via === 'integration'
            ? 'Digabungkan oleh layanan integrasi LingoGo'
            : 'Diambil langsung dari layanan kelompok mitra'}
        </Text>
      </ScrollView>
    </Screen>
  );
}
