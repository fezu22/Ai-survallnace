import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Switch, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDevices, setToken } from '../api';
import { C } from '../theme';

function Row({ label, value, onPress, right }) {
  return (
    <TouchableOpacity style={s.row} onPress={onPress} activeOpacity={onPress ? 0.7 : 1} disabled={!onPress}>
      <Text style={s.rowLabel}>{label}</Text>
      {value !== undefined && <Text style={s.rowValue}>{value}</Text>}
      {right}
    </TouchableOpacity>
  );
}

function Section({ title, children }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      <View style={s.sectionBody}>{children}</View>
    </View>
  );
}

export default function SettingsScreen({ route, navigation }) {
  const { user, onLogout } = route.params || {};

  const [devices,       setDevices]       = useState([]);
  const [loadingDevices,setLoadingDevices] = useState(true);
  const [notifications, setNotifications] = useState(true);
  const [mockMode,      setMockMode]      = useState(true); // read-only display

  useEffect(() => {
    getDevices()
      .then(setDevices)
      .catch(e => console.warn('devices:', e.message))
      .finally(() => setLoadingDevices(false));
  }, []);

  function handleLogout() {
    Alert.alert('Sign out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out', style: 'destructive',
        onPress: () => { setToken(null); onLogout?.(); },
      },
    ]);
  }

  const statusColor = st => ({ online: C.success, offline: C.muted, error: C.danger }[st] || C.muted);

  return (
    <SafeAreaView style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backIcon}>‹</Text>
          <Text style={s.backLabel}>Alerts</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Settings</Text>
        <View style={{ width: 70 }} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Account */}
        <Section title="Account">
          <Row label="Name"  value={user?.name  || '—'} />
          <Row label="Email" value={user?.email || '—'} />
          <Row label="Role"  value={user?.role  || '—'} />
        </Section>

        {/* API */}
        <Section title="API">
          <Row
            label="Mode"
            value={mockMode ? 'Mock (offline)' : 'Live Django API'}
            right={
              <Switch
                value={mockMode}
                onValueChange={setMockMode}
                trackColor={{ false: C.border, true: C.primary }}
                thumbColor="#fff"
              />
            }
          />
          <Row label="Base URL" value="http://10.0.2.2:8000" />
        </Section>

        {/* Notifications */}
        <Section title="Notifications">
          <Row
            label="Push alerts"
            right={
              <Switch
                value={notifications}
                onValueChange={setNotifications}
                trackColor={{ false: C.border, true: C.primary }}
                thumbColor="#fff"
              />
            }
          />
        </Section>

        {/* Devices */}
        <Section title={`Devices (${devices.length})`}>
          {loadingDevices ? (
            <ActivityIndicator color={C.primary} style={{ padding: 16 }} />
          ) : devices.length === 0 ? (
            <Text style={s.emptyText}>No devices</Text>
          ) : (
            devices.map((d, i) => (
              <View key={d.id} style={[s.row, i === devices.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={[s.dot, { backgroundColor: statusColor(d.status) }]} />
                <View style={{ flex: 1 }}>
                  <Text style={s.rowLabel}>{d.name}</Text>
                  <Text style={s.rowSub}>{d.location}</Text>
                </View>
                <Text style={[s.rowValue, { color: statusColor(d.status) }]}>
                  {d.status}
                </Text>
              </View>
            ))
          )}
        </Section>

        {/* Sign out */}
        <TouchableOpacity style={s.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
          <Text style={s.logoutText}>Sign out</Text>
        </TouchableOpacity>

        <Text style={s.version}>AI Surveillance v1.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root:         { flex: 1, backgroundColor: C.bg },
  header:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
  backBtn:      { flexDirection: 'row', alignItems: 'center', width: 70 },
  backIcon:     { fontSize: 28, color: C.primary, lineHeight: 32 },
  backLabel:    { fontSize: 16, color: C.primary },
  headerTitle:  { fontSize: 18, fontWeight: '600', color: C.text },
  scroll:       { padding: 16, paddingBottom: 48 },
  section:      { marginBottom: 24 },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: C.muted, letterSpacing: 0.8, marginBottom: 8, paddingHorizontal: 4 },
  sectionBody:  { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  row:          { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.border, gap: 10 },
  rowLabel:     { flex: 1, fontSize: 15, color: C.text },
  rowValue:     { fontSize: 14, color: C.muted },
  rowSub:       { fontSize: 12, color: C.muted, marginTop: 2 },
  dot:          { width: 8, height: 8, borderRadius: 4 },
  emptyText:    { padding: 16, color: C.muted, fontSize: 14 },
  logoutBtn:    { backgroundColor: C.dangerDim, borderRadius: 14, paddingVertical: 15, alignItems: 'center', borderWidth: 1, borderColor: C.danger, marginBottom: 20 },
  logoutText:   { color: C.danger, fontSize: 16, fontWeight: '600' },
  version:      { textAlign: 'center', color: C.faint, fontSize: 12 },
});
