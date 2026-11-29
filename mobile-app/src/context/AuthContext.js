import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import * as Api from '../services/ApiService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);   // { token, user }
  const [restoring, setRestoring] = useState(true);

  // Sesi pulih otomatis saat aplikasi dibuka.
  useEffect(() => {
    (async () => {
      try {
        setSession(await Api.loadSession());
      } catch {
        setSession(null);
      } finally {
        setRestoring(false);
      }
    })();
  }, []);

  const signIn = useCallback(async (email, password) => {
    const s = await Api.login(email, password);
    await Api.saveSession(s.token, s.user);
    setSession(s);
    return s;
  }, []);

  const signUp = useCallback(async (form) => {
    const s = await Api.register(form);
    await Api.saveSession(s.token, s.user);
    setSession(s);
    return s;
  }, []);

  const signOut = useCallback(async () => {
    if (session?.token) await Api.logout(session.token);
    await Api.clearSession();
    setSession(null);
  }, [session]);

  // Dipakai setelah preferensi diubah, supaya layar lain ikut terbarui.
  const updateUser = useCallback(async (user) => {
    setSession((s) => {
      if (!s) return s;
      const next = { ...s, user };
      Api.saveSession(s.token, user).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(() => ({
    session,
    token: session?.token || null,
    user: session?.user || null,
    ui: session?.user?.preferences?.ui_language || 'id',
    pron: session?.user?.preferences?.pron_style || 'id',
    restoring,
    signIn,
    signUp,
    signOut,
    updateUser,
  }), [session, restoring, signIn, signUp, signOut, updateUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
