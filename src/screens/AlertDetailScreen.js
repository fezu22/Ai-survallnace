import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ActivityIndicator, ScrollView, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Video from 'react-native-video';
import { getEvent, markFalseAlarm, undoFalseAlarm } from '../api';
import { C, SEVERITY, EVENT_LABEL, timeAgo } from '../theme';

export default function AlertDetailScreen({ route, navigation }) {
  const { eventId } = route.params;

  const [event,       setEvent]       = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [marking,     setMarking]     = useState(false);
  const [paused,      setPaused]      = useState(true);
  const [videoReady,  setVideoReady]  = useState(false);
  const [videoError,  setVideoError]  = useState(false);
  const videoRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await getEvent(eventId);
        setEvent(data);
      } catch (e) {
        Alert.alert('Error', e.message, [{ text: 'Back', onPress: () => navigation.goBack() }]);
      } finally {
        setLoading(false);
      }
    })();
  }, [eventId]);

  async function handleFalseAlarm() {
    if (!event) return;
    setMarking(true);
    try {
      if (event.is_false_alarm) {
        const updated = await undoFalseAlarm(event.id);
        setEvent(prev => ({ ...prev, is_false_alarm: updated.is_false_alarm }));
      } else {
        const updated = await markFalseAlarm(event.id);
        setEvent(prev => ({ ...prev, is_false_alarm: updated.is_false_alarm }));
      }
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setMarking(false);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={s.root}>
        <View style={s.center}><ActivityIndicator color={C.primary} size="large" /></View>
      </SafeAreaView>
    );
  }

  if (!event) return null;

  const sev = SEVERITY[event.severity] || SEVERITY.low;

  return (
    <SafeAreaView style={s.root}>
      {/* Back header */}
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backIcon}>‹</Text>
          <Text style={s.backLabel}>Alerts</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Clip player */}
        <View style={s.playerBox}>
          {!videoError ? (
            <>
              <Video
                ref={videoRef}
                source={{ uri: event.clip_url }}
                style={s.video}
                resizeMode="cover"
                paused={paused}
                repeat
                onLoad={() => setVideoReady(true)}
                onError={() => setVideoError(true)}
              />
              {/* Play / pause overlay */}
              <TouchableOpacity
                style={s.playOverlay}
                onPress={() => setPaused(p => !p)}
                activeOpacity={0.8}>
                {!videoReady ? (
                  <ActivityIndicator color="#fff" size="large" />
                ) : (
                  <View style={s.playBtn}>
                    <Text style={s.playIcon}>{paused ? '▶' : '⏸'}</Text>
                  </View>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <View style={s.noVideo}>
              <Text style={s.noVideoIcon}>📹</Text>
              <Text style={s.noVideoText}>Clip unavailable</Text>
            </View>
          )}
        </View>

        {/* Meta */}
        <View style={s.meta}>
          <View style={[s.sevBadge, { backgroundColor: sev.bg }]}>
            <Text style={[s.sevText, { color: sev.color }]}>{sev.label}</Text>
          </View>
          {event.is_false_alarm && (
            <View style={s.falsePill}>
              <Text style={s.falseText}>Marked as false alarm</Text>
            </View>
          )}
        </View>

        <Text style={s.eventType}>{EVENT_LABEL[event.type] || event.type}</Text>
        <Text style={s.deviceName}>{event.device_name}</Text>
        <Text style={s.timestamp}>{new Date(event.timestamp).toLocaleString()}</Text>

        {event.notes ? (
          <View style={s.notesBox}>
            <Text style={s.notesLabel}>Notes</Text>
            <Text style={s.notesText}>{event.notes}</Text>
          </View>
        ) : null}

        {/* False alarm toggle */}
        <TouchableOpacity
          style={[
            s.actionBtn,
            event.is_false_alarm ? s.undoBtn : s.falseAlarmBtn,
            marking && s.btnDisabled,
          ]}
          onPress={handleFalseAlarm}
          disabled={marking}
          activeOpacity={0.8}>
          {marking ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text style={s.actionIcon}>{event.is_false_alarm ? '↩' : '⚑'}</Text>
              <Text style={s.actionText}>
                {event.is_false_alarm ? 'Undo false alarm' : 'Mark as false alarm'}
              </Text>
            </>
          )}
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root:          { flex: 1, backgroundColor: C.bg },
  center:        { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header:        { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  backBtn:       { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backIcon:      { fontSize: 28, color: C.primary, lineHeight: 32 },
  backLabel:     { fontSize: 16, color: C.primary },
  scroll:        { paddingBottom: 40 },

  // Player
  playerBox:     { width: '100%', height: 220, backgroundColor: '#000', position: 'relative' },
  video:         { ...StyleSheet.absoluteFillObject },
  playOverlay:   { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  playBtn:       { width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  playIcon:      { fontSize: 22, color: '#fff' },
  noVideo:       { flex: 1, alignItems: 'center', justifyContent: 'center' },
  noVideoIcon:   { fontSize: 40, marginBottom: 8 },
  noVideoText:   { color: C.muted, fontSize: 14 },

  // Info
  meta:          { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 20, flexWrap: 'wrap' },
  sevBadge:      { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 7 },
  sevText:       { fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  falsePill:     { backgroundColor: C.faint, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 4 },
  falseText:     { color: C.muted, fontSize: 12, fontWeight: '600' },
  eventType:     { fontSize: 22, fontWeight: '700', color: C.text, paddingHorizontal: 20, marginTop: 12 },
  deviceName:    { fontSize: 15, color: C.muted, paddingHorizontal: 20, marginTop: 4 },
  timestamp:     { fontSize: 13, color: C.faint, paddingHorizontal: 20, marginTop: 4 },
  notesBox:      { margin: 20, backgroundColor: C.card, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: C.border },
  notesLabel:    { fontSize: 12, color: C.muted, fontWeight: '600', marginBottom: 6 },
  notesText:     { fontSize: 14, color: C.text, lineHeight: 20 },

  // Action button
  actionBtn:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginHorizontal: 20, marginTop: 8, paddingVertical: 15, borderRadius: 14 },
  falseAlarmBtn: { backgroundColor: C.dangerDim, borderWidth: 1, borderColor: C.danger },
  undoBtn:       { backgroundColor: C.primaryDim, borderWidth: 1, borderColor: C.primary },
  btnDisabled:   { opacity: 0.5 },
  actionIcon:    { fontSize: 18, color: C.text },
  actionText:    { fontSize: 16, fontWeight: '600', color: C.text },
});
