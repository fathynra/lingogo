import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  colors, gradient, radius, type,
} from '../theme';

const MAP = require('../../assets/map-nusantara.png');

export function Screen({ children, style }) {
  return <View style={[{ flex: 1, backgroundColor: colors.bg }, style]}>{children}</View>;
}

// Peta aslinya 1600x637. Ukurannya dihitung pasti dari lebar layar, bukan lewat
// aspectRatio: di dalam tata letak absolut aspectRatio tidak terhitung dan tingginya
// jadi nol, sehingga petanya hilang.
export const MAP_RATIO = 1600 / 637;
export const MAP_SRC = MAP;

/** Lebar penuh layar dengan tinggi mengikuti rasio asli, jadi peta tidak pernah gepeng. */
export function mapSize(width) {
  return { width, height: width / MAP_RATIO };
}

/**
 * Peta Nusantara sebagai cap air di atas gradien hijau. Dipasang di dasar kepala layar;
 * kalau kepalanya lebih pendek dari peta, bagian atas terpotong oleh kepala itu sendiri
 * — sama seperti di Figma, dan rasionya tetap utuh.
 */
function MapWatermark() {
  const { width } = useWindowDimensions();
  return (
    <Image
      source={MAP}
      resizeMode="cover"
      pointerEvents="none"
      style={{
        position: 'absolute', left: 0, bottom: 0, ...mapSize(width), opacity: 0.16,
      }}
    />
  );
}

/**
 * Kepala hijau bersudut membulat di bawah. Dipakai di semua layar utama.
 * `floating` memberi ruang bawah untuk elemen yang menumpuk tepi, mis. kolom pencarian.
 */
export function GreenHeader({ children, style }) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient
      colors={gradient.header}
      start={gradient.start}
      end={gradient.end}
      style={[styles.header, { paddingTop: insets.top + 14 }, style]}
    >
      <MapWatermark />
      <View>{children}</View>
    </LinearGradient>
  );
}

export function GradientButton({ title, onPress, loading, disabled }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => ({ opacity: disabled || loading ? 0.55 : pressed ? 0.9 : 1 })}
    >
      <LinearGradient
        colors={gradient.button}
        start={gradient.start}
        end={gradient.end}
        style={styles.button}
      >
        {loading
          ? <ActivityIndicator color={colors.onGreen} />
          : <Text style={styles.buttonText}>{title}</Text>}
      </LinearGradient>
    </Pressable>
  );
}

/** Tombol di atas latar hijau: isi putih (utama) atau bergaris putih (sekunder). */
export function HeroButton({ title, onPress, outline }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        outline
          ? { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.8)' }
          : { backgroundColor: colors.card },
        { opacity: pressed ? 0.9 : 1 },
      ]}
    >
      <Text style={[styles.buttonText, { color: outline ? colors.onGreen : colors.text }]}>
        {title}
      </Text>
    </Pressable>
  );
}

export function SoftButton({
  title, onPress, danger, filled,
}) {
  const bg = danger
    ? (filled ? colors.danger : colors.dangerBg)
    : (filled ? colors.green600 : colors.mint);
  const fg = filled ? colors.onGreen : (danger ? colors.danger : colors.text);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: pressed ? 0.9 : 1 },
      ]}
    >
      <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Input({ label, error, ...props }) {
  return (
    <View style={{ gap: 7 }}>
      {label ? <Text style={type.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        style={[styles.input, error && { borderColor: colors.danger }]}
        {...props}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Loading({ label }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.green500} size="large" />
      {label ? <Text style={[type.small, { marginTop: 12 }]}>{label}</Text> : null}
    </View>
  );
}

/** Lingkaran mint berisi ikon, dipakai di keadaan kosong seperti di Figma. */
export function RoundIcon({ children, size = 96, tone = 'mint' }) {
  return (
    <View style={{
      width: size,
      height: size,
      borderRadius: size / 2,
      backgroundColor: tone === 'mint' ? colors.mint : colors.segment,
      alignItems: 'center',
      justifyContent: 'center',
    }}
    >
      {children}
    </View>
  );
}

/** Layar gagal penuh. Hanya untuk kegagalan API LingoGo sendiri. */
export function ErrorState({ title, message, retryLabel, onRetry }) {
  return (
    <View style={styles.center}>
      <Text style={[type.section, { textAlign: 'center' }]}>{title}</Text>
      <Text style={[type.small, { textAlign: 'center', marginTop: 8, marginBottom: 20 }]}>
        {message}
      </Text>
      {onRetry ? (
        <View style={{ alignSelf: 'stretch' }}>
          <SoftButton title={retryLabel} onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

export function EmptyState({ icon, title, message }) {
  return (
    <View style={styles.center}>
      {icon ? <View style={{ marginBottom: 22 }}>{icon}</View> : null}
      <Text style={[type.section, { textAlign: 'center', fontSize: 15 }]}>{title}</Text>
      {message
        ? <Text style={[type.small, { textAlign: 'center', marginTop: 8 }]}>{message}</Text>
        : null}
    </View>
  );
}

/**
 * Pemberitahuan satu seksi. Dipakai saat sumber luar mati: seksi lain tetap terisi.
 * `source` berbentuk sama baik dari layanan integrasi maupun jalur langsung.
 */
export function SourceNotice({
  source, onRetry, retryLabel, staleLabel, downLabel,
}) {
  if (!source || (source.available && !source.degraded)) return null;
  const failed = !source.available;
  return (
    <View style={[styles.notice, { backgroundColor: failed ? colors.dangerBg : colors.mint }]}>
      <Text style={[type.small, { color: failed ? colors.danger : colors.text, flex: 1 }]}>
        {failed ? source.message || downLabel : staleLabel}
      </Text>
      {failed && onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button">
          <Text style={styles.noticeAction}>{retryLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Chip bahasa di dalam kepala hijau: aktif putih, nonaktif putih tembus pandang. */
export function HeaderChip({ label, active, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, { backgroundColor: active ? colors.card : colors.chipIdle }]}
    >
      <Text style={{
        fontSize: 14,
        fontWeight: '700',
        color: active ? colors.text : colors.onGreen,
      }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Pilihan dua ruas seperti Bahasa di Pengaturan. */
export function Segmented({ options, value, onChange }) {
  return (
    <View style={styles.segment}>
      {options.map((opt) => {
        const active = opt.value === value;
        const body = (
          <Text style={{
            fontSize: 15,
            fontWeight: '700',
            color: active ? colors.onGreen : colors.muted,
          }}
          >
            {opt.label}
          </Text>
        );
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="button"
            onPress={() => onChange(opt.value)}
            style={{ flex: 1 }}
          >
            {active ? (
              <LinearGradient
                colors={gradient.button}
                start={gradient.start}
                end={gradient.end}
                style={styles.segmentItem}
              >
                {body}
              </LinearGradient>
            ) : (
              <View style={styles.segmentItem}>{body}</View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Avatar({ name, size = 44, onGreen }) {
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  return (
    <View style={{
      width: size,
      height: size,
      borderRadius: size / 2,
      backgroundColor: onGreen ? colors.card : colors.green500,
      alignItems: 'center',
      justifyContent: 'center',
    }}
    >
      <Text style={{
        color: onGreen ? colors.text : colors.onGreen,
        fontWeight: '800',
        fontSize: size / 2.4,
      }}
      >
        {initial}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 22,
    paddingBottom: 22,
    borderBottomLeftRadius: radius.header,
    borderBottomRightRadius: radius.header,
    overflow: 'hidden',
  },
  button: {
    minHeight: 54,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  buttonText: { fontSize: 16, fontWeight: '700', color: colors.onGreen },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    fontSize: 15,
    color: colors.ink,
  },
  errorText: { fontSize: 12, color: colors.danger },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.sm,
    padding: 12,
  },
  noticeAction: { fontSize: 13, fontWeight: '700', color: colors.green600 },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.segment,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    minHeight: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
