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
import { isValid, validateLogin } from '../utils/validators';

export default function LoginScreen({ navigation }) {
  const { signIn, ui } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k) => (v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setFailure(null);
  };

  const submit = async () => {
    const found = validateLogin(form, ui);
    setErrors(found);
    if (!isValid(found)) return;
    setBusy(true);
    try {
      await signIn(form.email, form.password);
    } catch (e) {
      setFailure(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <GreenHeader style={{ paddingBottom: 30 }}>
        <Text style={type.headerTitle}>{t(ui, 'masuk')}</Text>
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
            label={t(ui, 'email')}
            placeholder={t(ui, 'emailHint')}
            value={form.email}
            onChangeText={set('email')}
            error={errors.email}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <Input
            label={t(ui, 'sandi')}
            placeholder={t(ui, 'sandiHint')}
            value={form.password}
            onChangeText={set('password')}
            error={errors.password}
            secureTextEntry
          />

          {failure ? <Text style={{ color: colors.danger, fontSize: 13 }}>{failure}</Text> : null}

          <GradientButton title={t(ui, 'masuk')} onPress={submit} loading={busy} />

          <Pressable onPress={() => navigation.navigate('Register')} accessibilityRole="button">
            <Text style={[type.small, { textAlign: 'center', color: colors.green600 }]}>
              {t(ui, 'belumPunya')}
              {'  '}
              <Text style={{ fontWeight: '800' }}>{t(ui, 'daftar')}</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
