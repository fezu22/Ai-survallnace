import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, KeyboardAvoidingView,
  Platform, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { login, getMe, logout, USE_MOCK } from '../api';
import { C } from '../theme';

export default function LoginScreen({ onLogin }) {
  const [email,    setEmail]    = useState(USE_MOCK ? 'admin@example.com' : '');
  const [password, setPassword] = useState(USE_MOCK ? 'password' : '');
  const [loading,  setLoading]  = useState(false);

  async function handleLogin() {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Enter email and password.');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
      try { onLogin(await getMe()); }
      catch (error) { await logout(); throw error; }
    } catch (e) {
      Alert.alert('Login failed', e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={s.root}>
      <KeyboardAvoidingView
        style={s.inner}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>

        {/* Logo / title */}
        <View style={s.header}>
          <View style={s.logoBox}>
            <Text style={s.logoIcon}>🛡</Text>
          </View>
          <Text style={s.title}>AI Surveillance</Text>
          <Text style={s.subtitle}>Sign in to continue</Text>
        </View>

        {/* Form */}
        <View style={s.form}>
          <Text style={s.label}>Email</Text>
          <TextInput
            style={s.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholderTextColor={C.muted}
            placeholder="you@example.com"
          />

          <Text style={[s.label, s.passwordLabel]}>Password</Text>
          <TextInput
            style={s.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholderTextColor={C.muted}
            placeholder="••••••••"
          />

          <TouchableOpacity
            style={[s.btn, loading && s.btnDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.8}>
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={s.btnText}>Sign in</Text>}
          </TouchableOpacity>
        </View>

        {USE_MOCK && <Text style={s.hint}>Mock credentials pre-filled above</Text>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root:       { flex: 1, backgroundColor: C.bg },
  inner:      { flex: 1, justifyContent: 'center', paddingHorizontal: 28 },
  header:     { alignItems: 'center', marginBottom: 44 },
  logoBox:    { width: 72, height: 72, borderRadius: 20, backgroundColor: C.primaryDim, alignItems: 'center', justifyContent: 'center', marginBottom: 16, borderWidth: 1, borderColor: C.primary },
  logoIcon:   { fontSize: 34 },
  title:      { fontSize: 26, fontWeight: '700', color: C.text, letterSpacing: 0.3 },
  subtitle:   { fontSize: 14, color: C.muted, marginTop: 6 },
  form:       { backgroundColor: C.card, borderRadius: 16, padding: 24, borderWidth: 1, borderColor: C.border },
  label:      { fontSize: 13, color: C.muted, marginBottom: 8, fontWeight: '500' },
  passwordLabel: { marginTop: 16 },
  input:      { backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: C.text },
  btn:        { marginTop: 24, backgroundColor: C.primary, borderRadius: 12, paddingVertical: 15, alignItems: 'center' },
  btnDisabled:{ opacity: 0.6 },
  btnText:    { color: '#fff', fontSize: 16, fontWeight: '600' },
  hint:       { textAlign: 'center', color: C.faint, fontSize: 12, marginTop: 20 },
});
