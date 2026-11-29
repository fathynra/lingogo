import React, { useState } from 'react';
import {
  Modal, ScrollView, Text, View,
} from 'react-native';

import {
  Avatar, GreenHeader, Screen, Segmented, SoftButton,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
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
      // Gaya pelafalan ikut bahasa antarmuka, jadi satu pilihan mengubah seluruh isi.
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
      <GreenHeader style={{ paddingBottom: 26 }}>
        <Text style={[type.headerTitle, { marginBottom: 18 }]}>{t(ui, 'pengaturan')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Avatar name={user?.name} size={58} onGreen />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 19, fontWeight: '800', color: colors.onGreen }}>
              {user?.name}
            </Text>
            <Text style={type.headerSub}>{user?.email}</Text>
          </View>
        </View>
      </GreenHeader>

      <ScrollView contentContainerStyle={{ padding: 22, gap: 12 }}>
        <Text style={type.label}>{t(ui, 'bahasa')}</Text>
        <Segmented
          value={ui}
          onChange={pickLanguage}
          options={[
            { value: 'id', label: 'Indonesia' },
            { value: 'en', label: 'English' },
          ]}
        />
        {busy ? <Text style={type.small}>{t(ui, 'menyimpan')}</Text> : null}
        {failure ? <Text style={{ color: colors.danger, fontSize: 13 }}>{failure}</Text> : null}

        <View style={{ marginTop: 26 }}>
          <SoftButton title={t(ui, 'keluar')} danger onPress={() => setConfirm(true)} />
        </View>
      </ScrollView>

      <Modal
        visible={confirm}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirm(false)}
      >
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(31,42,38,0.55)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 32,
        }}
        >
          <View style={{
            backgroundColor: colors.card,
            borderRadius: radius.lg,
            padding: 24,
            width: '100%',
            gap: 20,
          }}
          >
            <Text style={[type.section, { textAlign: 'center', fontSize: 17 }]}>
              {t(ui, 'keluarTanya')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <SoftButton title={t(ui, 'batal')} onPress={() => setConfirm(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <SoftButton
                  title={t(ui, 'keluar')}
                  danger
                  filled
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
