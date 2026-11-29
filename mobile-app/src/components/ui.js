import React from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';

import { colors, radius, type } from '../theme';

export function Button({ title, onPress, secondary, danger, disabled, loading }) {
  const bg = danger ? colors.error : secondary ? 'transparent' : colors.primary;
  const fg = secondary ? colors.primary : '#FFFFFF';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled || loading ? 0.5 : pressed ? 0.85 : 1 },
        secondary && styles.buttonOutline,
      ]}
    >
      {loading
        ? <ActivityIndicator color={fg} />
        : <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Input({ label, error, ...props }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={type.small}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        style={[styles.input, error && { borderColor: colors.error }]}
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
      <ActivityIndicator color={colors.primary} size="large" />
      {label ? <Text style={[type.small, { marginTop: 12 }]}>{label}</Text> : null}
    </View>
  );
}

/** Layar gagal penuh. Hanya untuk kegagalan API LingoGo sendiri. */
export function ErrorState({ message, onRetry }) {
  return (
    <View style={styles.center}>
      <Text style={[type.section, { textAlign: 'center' }]}>Tidak dapat memuat data</Text>
      <Text style={[type.small, { textAlign: 'center', marginTop: 8, marginBottom: 20 }]}>
        {message}
      </Text>
      {onRetry ? <Button title="Coba lagi" onPress={onRetry} secondary /> : null}
    </View>
  );
}

export function EmptyState({ title, message }) {
  return (
    <View style={styles.center}>
      <Text style={[type.section, { textAlign: 'center' }]}>{title}</Text>
      {message
        ? <Text style={[type.small, { textAlign: 'center', marginTop: 8 }]}>{message}</Text>
        : null}
    </View>
  );
}

/**
 * Pemberitahuan satu seksi. Dipakai saat kelompok lain mati: bagian lain di layar
 * tetap terisi, hanya seksi ini yang memberi kabar. `source` datang dari layanan
 * integrasi atau dari jalur langsung; keduanya bentuknya sama.
 */
export function SourceNotice({ source, onRetry }) {
  if (!source || (source.available && !source.degraded)) return null;
  const failed = !source.available;
  return (
    <View style={[styles.notice, { backgroundColor: failed ? colors.errorSoft : colors.warnSoft }]}>
      <Text style={[type.small, { color: failed ? colors.error : colors.text, flex: 1 }]}>
        {failed
          ? source.message || 'Layanan mitra sedang tidak tersedia.'
          : 'Data mungkin belum terbaru.'}
      </Text>
      {failed && onRetry
        ? (
          <Pressable onPress={onRetry} accessibilityRole="button">
            <Text style={styles.noticeAction}>Coba lagi</Text>
          </Pressable>
        )
        : null}
    </View>
  );
}

export function Chip({ label, active, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, active && { backgroundColor: colors.primary, borderColor: colors.primary }]}
    >
      <Text style={[type.small, { color: active ? '#FFFFFF' : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Avatar({ name, size = 44 }) {
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: size / 2.4 }}>{initial}</Text>
    </View>
  );
}

export function Screen({ children, style }) {
  return <View style={[{ flex: 1, backgroundColor: colors.bg }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  buttonOutline: { borderWidth: 1.5, borderColor: colors.primary },
  buttonText: { fontSize: 16, fontWeight: '700' },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.text,
  },
  errorText: { fontSize: 12, color: colors.error },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.md,
    padding: 12,
  },
  noticeAction: { fontSize: 13, fontWeight: '700', color: colors.primary },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  avatar: { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
