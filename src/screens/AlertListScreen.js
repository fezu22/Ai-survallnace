import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getEvents } from '../api';
import { C, SEVERITY, EVENT_LABEL, timeAgo } from '../theme';

function Badge({ severity }) {
  const s = SEVERITY[severity] || SEVERITY.low;
  return (
    <View style={[badge.wrap, { backgroundColor: s.bg }]}>
      <Text style={[badge.text, { color: s.color }]}>{s.label}</Text>
    </View>
  );
}
const badge = StyleSheet.create({
  wrap: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  text: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
});

function EventCard({ event, onPress }) {
  return (
    <TouchableOpacity style={s.card} onPress={() => onPress(event)} activeOpacity={0.75}>
      <View style={s.cardTop}>
        <Badge severity={event.severity} />
        {event.is_false_alarm && (
          <View style={s.falsePill}>
            <Text style={s.falseText}>False alarm</Text>
          </View>
        )}
        <Text style={s.time}>{timeAgo(event.timestamp)}</Text>
      </View>
      <Text style={s.eventType}>{EVENT_LABEL[event.type] || event.type}</Text>
      <Text style={s.deviceName}>{event.device_name}</Text>
      {event.notes ? <Text style={s.notes} numberOfLines={2}>{event.notes}</Text> : null}
    </TouchableOpacity>
  );
}

export default function AlertListScreen({ navigation, user, onLogout }) {
  const [events,     setEvents]     = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error,      setError]      = useState(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError(null);
    try {
      const data = await getEvents();
      // Sort: critical/high first, then by time
      data.sort((a, b) => {
        const rank = { critical: 0, high: 1, medium: 2, low: 3 };
        const r = (rank[a.severity] ?? 4) - (rank[b.severity] ?? 4);
        if (r !== 0) return r;
        return new Date(b.timestamp) - new Date(a.timestamp);
      });
      setEvents(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const unread = events.filter(e => !e.is_false_alarm).length;

  return (
    <SafeAreaView style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <View>
          <Text style={s.headerTitle}>Alerts</Text>
          {unread > 0 && <Text style={s.headerSub}>{unread} active</Text>}
        </View>
        <View style={s.headerRight}>
          <TouchableOpacity style={s.iconBtn} onPress={() => navigation.navigate('Settings', { user, onLogout })}>
            <Text style={s.iconBtnText}>⚙</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={s.center}>
          <ActivityIndicator color={C.primary} size="large" />
        </View>
      ) : error ? (
        <View style={s.center}>
          <Text style={s.errorText}>{error}</Text>
          <TouchableOpacity style={s.retryBtn} onPress={() => load()}>
            <Text style={s.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={e => e.id}
          renderItem={({ item }) => (
            <EventCard
              event={item}
              onPress={ev => navigation.navigate('AlertDetail', { eventId: ev.id })}
            />
          )}
          contentContainerStyle={s.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={C.primary} />
          }
          ListEmptyComponent={
            <View style={s.center}>
              <Text style={{ color: C.muted }}>No alerts</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root:        { flex: 1, backgroundColor: C.bg },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  headerTitle: { fontSize: 24, fontWeight: '700', color: C.text },
  headerSub:   { fontSize: 13, color: C.muted, marginTop: 2 },
  headerRight: { flexDirection: 'row', gap: 8 },
  iconBtn:     { width: 40, height: 40, borderRadius: 10, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.border },
  iconBtnText: { fontSize: 20, color: C.muted },
  list:        { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  card:        { backgroundColor: C.card, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.border },
  cardTop:     { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  falsePill:   { backgroundColor: C.faint, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  falseText:   { color: C.muted, fontSize: 11, fontWeight: '600' },
  time:        { marginLeft: 'auto', color: C.muted, fontSize: 12 },
  eventType:   { fontSize: 16, fontWeight: '600', color: C.text, marginBottom: 4 },
  deviceName:  { fontSize: 13, color: C.muted },
  notes:       { fontSize: 13, color: C.muted, marginTop: 6, lineHeight: 18 },
  center:      { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  errorText:   { color: C.danger, textAlign: 'center', marginBottom: 16 },
  retryBtn:    { backgroundColor: C.primary, paddingHorizontal: 24, paddingVertical: 10, borderRadius: 10 },
  retryText:   { color: '#fff', fontWeight: '600' },
});
