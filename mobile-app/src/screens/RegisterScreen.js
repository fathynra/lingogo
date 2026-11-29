import React, { useState } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, Text,
} from 'react-native';

import { Button, Input, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { colors, type } from '../theme';
import { isValid, validateRegister } from '../utils/validators';

export default function RegisterScreen({ navigation }) {
  const { signUp } = useAuth();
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
    const found = validateRegister(form);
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
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={{ padding: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
          <Text style={type.title}>Daftar</Text>

          <Input
            label="Nama"
            placeholder="Nama lengkap"
            value={form.name}
            onChangeText={set('name')}
            error={errors.name}
            maxLength={100}
          />
          <Input
            label="Email"
            placeholder="nama@email.com"
            value={form.email}
            onChangeText={set('email')}
            error={errors.email}
            autoCapitalize="none"
            keyboardType="email-address"
            maxLength={150}
          />
          <Input
            label="Kata sandi"
            placeholder="Minimal 8 karakter"
            value={form.password}
            onChangeText={set('password')}
            error={errors.password}
            secureTextEntry
            maxLength={72}
          />

          {failure ? <Text style={{ color: colors.error, fontSize: 13 }}>{failure}</Text> : null}

          <Button title="Daftar" onPress={submit} loading={busy} />

          <Pressable onPress={() => navigation.navigate('Login')} accessibilityRole="button">
            <Text style={[type.small, { textAlign: 'center' }]}>
              Sudah punya akun? <Text style={{ color: colors.primary, fontWeight: '700' }}>Masuk</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
