import React, { useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';

import {
  Avatar, Button, Card, Chip, Screen,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import * as Api from '../services/ApiService';
import { colors, radius, type } from '../theme';

export default function SettingsScreen() {
  const {
    token, user, ui, signOut, updateUser,
  } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);

  const pickLanguage = async (lang) => {
    if (lang === ui) return;
    setFailure(null);
    setBusy(true);
    try {
      // Gaya pelafalan ikut bahasa antarmuka: pembaca Indonesia dapat panduan versi id.
      const prefs = await Api.updatePreferences(token, { ui_language: lang, pron_style: lang });
      await updateUser({ ...user, preferences: prefs });
    } catch (e) {
      setFailure(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 22 }}>
        <Text style={type.title}>Pengaturan</Text>

        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar name={user?.name} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={[type.body, { fontWeight: '700' }]}>{user?.name}</Text>
            <Text style={type.small}>{user?.email}</Text>
          </View>
        </Card>

        <View style={{ gap: 10 }}>
          <Text style={type.section}>Bahasa</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Indonesia" active={ui === 'id'} onPress={() => pickLanguage('id')} />
            <Chip label="English" active={ui === 'en'} onPress={() => pickLanguage('en')} />
          </View>
          {busy ? <Text style={type.small}>Menyimpan...</Text> : null}
          {failure ? <Text style={{ color: colors.error, fontSize: 13 }}>{failure}</Text> : null}
        </View>

        <Button title="Keluar" danger onPress={() => setConfirm(true)} />
      </ScrollView>

      <Modal visible={confirm} transparent animationType="fade" onRequestClose={() => setConfirm(false)}>
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(28,43,42,0.45)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 32,
        }}
        >
          <View style={{
            backgroundColor: colors.card,
            borderRadius: radius.lg,
            padding: 22,
            width: '100%',
            gap: 18,
          }}
          >
            <Text style={[type.section, { textAlign: 'center' }]}>Keluar dari akun?</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Button title="Batal" secondary onPress={() => setConfirm(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Keluar"
                  danger
                  onPress={async () => { setConfirm(false); await signOut(); }}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
