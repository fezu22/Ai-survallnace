import React, { useState, useCallback, useRef } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getEvents } from '../api';
import { C, EVENT_LABEL, timeAgo } from '../theme';

function EventCard({ event, onPress }) {
  return (
    <TouchableOpacity style={s.card} onPress={() => onPress(event)} activeOpacity={0.75}>
      <View style={s.cardTop}>
        {event.status === 'false_alarm' && <View style={s.falsePill}><Text style={s.falseText}>False alarm</Text></View>}
        <Text style={s.time}>{timeAgo(event.occurred_at)}</Text>
      </View>
      <Text style={s.eventType}>{EVENT_LABEL[event.type] || event.type}</Text>
      <Text style={s.deviceName}>{event.camera_name}</Text>
    </TouchableOpacity>
  );
}

export default function AlertListScreen({ navigation, user, onLogout }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [nextPage, setNextPage] = useState(null);
  const generation = useRef(0);
  const morePending = useRef(false);

  const load = useCallback(async () => {
    const current = ++generation.current;
    morePending.current = false;
    setLoadingMore(false);
    setRefreshing(true);
    setError(null);
    try {
      const data = await getEvents(1);
      if (current !== generation.current) return;
      setEvents(data.results);
      setNextPage(data.next ? 2 : null);
    } catch (e) {
      if (current === generation.current) setError(e.message);
    } finally {
      if (current === generation.current) { setLoading(false); setRefreshing(false); }
    }
  }, []);

  useFocusEffect(useCallback(() => {
    load();
    return () => { generation.current += 1; };
  }, [load]));

  const loadMore = async () => {
    if (!nextPage || refreshing || morePending.current) return;
    morePending.current = true;
    setLoadingMore(true);
    const current = generation.current;
    try {
      const data = await getEvents(nextPage);
      if (current !== generation.current) return;
      setEvents(previous => [...previous, ...data.results.filter(item => !previous.some(old => old.id === item.id))]);
      setNextPage(data.next ? nextPage + 1 : null);
      setError(null);
    } catch (e) {
      if (current === generation.current) setError(e.message);
    } finally {
      if (current === generation.current) { morePending.current = false; setLoadingMore(false); }
    }
  };

  const active = events.filter(event => event.status === 'new').length;
  return (
    <SafeAreaView style={s.root}>
      <View style={s.header}>
        <View><Text style={s.headerTitle}>Alerts</Text>{active > 0 && <Text style={s.headerSub}>{active} active</Text>}</View>
        <TouchableOpacity style={s.iconBtn} onPress={() => navigation.navigate('Settings', { user, onLogout })}><Text style={s.iconBtnText}>Settings</Text></TouchableOpacity>
      </View>
      {error && <TouchableOpacity onPress={load}><Text style={s.errorText}>{error} — tap to retry</Text></TouchableOpacity>}
      {loading ? <View style={s.center}><ActivityIndicator color={C.primary} size="large" /></View> : (
        <FlatList data={events} keyExtractor={event => String(event.id)}
          renderItem={({ item }) => <EventCard event={item} onPress={event => navigation.navigate('AlertDetail', { eventId: event.id })} />}
          contentContainerStyle={s.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={C.primary} />}
          onEndReached={loadMore} onEndReachedThreshold={0.5}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={C.primary} /> : null}
          ListEmptyComponent={!error ? <View style={s.center}><Text style={{ color: C.muted }}>No alerts</Text></View> : null}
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
