import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import {
  Card, EmptyState, ErrorState, GreenHeader, Loading, RoundIcon, Screen, SourceNotice,
} from '../components/ui';
import { useAsync } from '../components/useAsync';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import * as Api from '../services/ApiService';
import { colors, type } from '../theme';

const tahun = (item) => {
  if (item.year == null) return null;
  return item.year_end && item.year_end !== item.year
    ? `${item.year}–${item.year_end}`
    : String(item.year);
};

function Section({
  title, source, ui, onRetry, isEmpty, emptyTitle, emptyMessage, children,
}) {
  return (
    <View style={{ gap: 12 }}>
      <Text style={type.section}>{title}</Text>
      <SourceNotice
        source={source}
        onRetry={onRetry}
        retryLabel={t(ui, 'cobaLagi')}
        staleLabel={t(ui, 'belumTerbaru')}
        downLabel={t(ui, 'sumberMati')}
      />
      {source?.available === false ? null : isEmpty ? (
        <Card>
          <Text style={[type.body, { fontWeight: '700' }]}>{emptyTitle}</Text>
          <Text style={[type.small, { marginTop: 4 }]}>{emptyMessage}</Text>
        </Card>
      ) : children}
    </View>
  );
}

export default function LearnScreen({ route, navigation }) {
  const { token, user, ui } = useAuth();
  const city = route?.params?.city || null;
  const cityCode = city?.code || user?.preferences?.default_city || null;

  const {
    loading, error, data, reload,
  } = useAsync(
    () => (cityCode ? Api.getDestinationGuide(token, cityCode, ui) : Promise.resolve(null)),
    [cityCode, ui]
  );

  const dest = data?.destination;
  // Dibuka dari layar Frasa: ada tombol kembali. Dibuka dari tab: tidak ada.
  const pushed = Boolean(city);
  const header = (
    <GreenHeader style={{ paddingBottom: 22 }}>
      {pushed ? (
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          hitSlop={12}
          style={{ marginBottom: 14 }}
        >
          <Ionicons name="arrow-back" size={24} color={colors.onGreen} />
        </Pressable>
      ) : null}
      <Text style={type.headerTitle}>{t(ui, 'lanjutBelajar')}</Text>
      {dest ? (
        <Text style={type.headerSub}>
          {dest.city}
          {dest.primary_language ? ` · ${dest.primary_language.name}` : ''}
        </Text>
      ) : null}
    </GreenHeader>
  );

  if (!cityCode) {
    return (
      <Screen>
        {header}
        <EmptyState
          icon={(
            <RoundIcon>
              <Ionicons name="compass-outline" size={38} color={colors.green600} />
            </RoundIcon>
          )}
          title={t(ui, 'belumAdaDestinasi')}
          message={t(ui, 'belumAdaDestinasiPesan')}
        />
      </Screen>
    );
  }
  if (loading && !data) {
    return <Screen>{header}<Loading label={t(ui, 'menyusunPanduan')} /></Screen>;
  }
  // Layar gagal penuh hanya untuk kegagalan API LingoGo sendiri.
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

  const heritage = data?.heritage;
  const courses = data?.courses;

  return (
    <Screen>
      {header}
      <ScrollView contentContainerStyle={{ padding: 22, gap: 26 }}>
        <Section
          title={t(ui, 'sejarah')}
          source={heritage?.source}
          ui={ui}
          onRetry={reload}
          isEmpty={(heritage?.items || []).length === 0}
          emptyTitle={t(ui, 'belumAdaSejarah')}
          emptyMessage={t(ui, 'belumAdaSejarahPesan')}
        >
          <View style={{ gap: 12 }}>
            {(heritage?.items || []).map((item) => (
              <Card key={item.id} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <Text style={[type.section, { flex: 1 }]}>{item.name}</Text>
                  {tahun(item)
                    ? <Text style={{ fontSize: 13, fontWeight: '700', color: colors.green600 }}>{tahun(item)}</Text>
                    : null}
                </View>
                <Text style={type.small}>
                  {item.kind === 'figure' ? t(ui, 'tokoh') : t(ui, 'peristiwa')}
                  {item.location ? ` · ${item.location}` : ''}
                </Text>
                {item.description
                  ? <Text style={[type.body, { marginTop: 4 }]}>{item.description}</Text>
                  : null}
              </Card>
            ))}
          </View>
        </Section>

        <Section
          title={t(ui, 'kelas')}
          source={courses?.source}
          ui={ui}
          onRetry={reload}
          isEmpty={(courses?.items || []).length === 0}
          emptyTitle={t(ui, 'belumAdaKelas')}
          emptyMessage={t(ui, 'belumAdaKelasPesan')}
        >
          <View style={{ gap: 12 }}>
            {(courses?.items || []).map((c) => (
              <Card key={c.id} style={{ gap: 4 }}>
                <Text style={type.section}>{c.title}</Text>
                <Text style={type.small}>
                  {c.category || t(ui, 'umum')}
                  {c.matched ? ` · ${t(ui, 'sesuaiDestinasi')}` : ''}
                </Text>
                {c.description
                  ? <Text style={type.body} numberOfLines={3}>{c.description}</Text>
                  : null}
              </Card>
            ))}
          </View>
        </Section>
      </ScrollView>
    </Screen>
  );
}
