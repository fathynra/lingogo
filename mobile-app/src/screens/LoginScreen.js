import React, { useState } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View,
} from 'react-native';

import { Button, Input, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { colors, type } from '../theme';
import { isValid, validateLogin } from '../utils/validators';

export default function LoginScreen({ navigation }) {
  const { signIn } = useAuth();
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
    const found = validateLogin(form);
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
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={{ padding: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
          <Text style={type.title}>Masuk</Text>

          <Input
            label="Email"
            placeholder="nama@email.com"
            value={form.email}
            onChangeText={set('email')}
            error={errors.email}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <Input
            label="Kata sandi"
            placeholder="••••••••"
            value={form.password}
            onChangeText={set('password')}
            error={errors.password}
            secureTextEntry
          />

          {failure ? <Text style={{ color: colors.error, fontSize: 13 }}>{failure}</Text> : null}

          <Button title="Masuk" onPress={submit} loading={busy} />

          <Pressable onPress={() => navigation.navigate('Register')} accessibilityRole="button">
            <Text style={[type.small, { textAlign: 'center' }]}>
              Belum punya akun? <Text style={{ color: colors.primary, fontWeight: '700' }}>Daftar</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
