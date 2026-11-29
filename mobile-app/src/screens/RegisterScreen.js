import React, { useState } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, Text,
} from 'react-native';

import {
  GradientButton, GreenHeader, Input, Screen,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import { colors, type } from '../theme';
import { isValid, validateRegister } from '../utils/validators';

export default function RegisterScreen({ navigation }) {
  const { signUp, ui } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k) => (v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setFailure(null);
  };

  const submit = async () => {
    const found = validateRegister(form, ui);
    setErrors(found);
    if (!isValid(found)) return;
    setBusy(true);
    try {
      await signUp(form);
    } catch (e) {
      setFailure(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <GreenHeader style={{ paddingBottom: 30 }}>
        <Text style={type.headerTitle}>{t(ui, 'daftar')}</Text>
      </GreenHeader>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: 22, paddingTop: 28, gap: 16 }}
          keyboardShouldPersistTaps="handled"
        >
          <Input
            label={t(ui, 'nama')}
            placeholder={t(ui, 'namaHint')}
            value={form.name}
            onChangeText={set('name')}
            error={errors.name}
            maxLength={100}
          />
          <Input
            label={t(ui, 'email')}
            placeholder={t(ui, 'emailHint')}
            value={form.email}
            onChangeText={set('email')}
            error={errors.email}
            autoCapitalize="none"
            keyboardType="email-address"
            maxLength={150}
          />
          <Input
            label={t(ui, 'sandi')}
            placeholder={t(ui, 'sandiHintDaftar')}
            value={form.password}
            onChangeText={set('password')}
            error={errors.password}
            secureTextEntry
            maxLength={72}
          />

          {failure ? <Text style={{ color: colors.danger, fontSize: 13 }}>{failure}</Text> : null}

          <GradientButton title={t(ui, 'daftar')} onPress={submit} loading={busy} />

          <Pressable onPress={() => navigation.navigate('Login')} accessibilityRole="button">
            <Text style={[type.small, { textAlign: 'center', color: colors.green600 }]}>
              {t(ui, 'sudahPunya')}
              {'  '}
              <Text style={{ fontWeight: '800' }}>{t(ui, 'masuk')}</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
