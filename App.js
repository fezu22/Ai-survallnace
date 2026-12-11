import React, { useEffect, useState, useRef } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import LoginScreen from './src/screens/LoginScreen';
import AppNavigator, { navigateToAlert } from './src/navigation/index';
import { restoreSession, setSessionExpiredHandler, registerDevice } from './src/api';
import {
  registerPushToken,
  setupForegroundHandler,
  getInitialNotificationEventId,
  onNotificationOpenedApp,
} from './src/push';

export default function App() {
  const [user, setUser] = useState(null);
  const [restoring, setRestoring] = useState(true);
  const pushRegistered = useRef(false);

  // Restore session on mount
  useEffect(() => {
    let active = true;
    setSessionExpiredHandler(() => { if (active) setUser(null); });
    restoreSession()
      .then(value => { if (active) setUser(value); })
      .catch(() => {})
      .finally(() => { if (active) setRestoring(false); });
    return () => {
      active = false;
      setSessionExpiredHandler(null);
    };
  }, []);

  // Register push token once after user is set
  useEffect(() => {
    if (!user || pushRegistered.current) return;
    pushRegistered.current = true;
    registerPushToken(registerDevice);
  }, [user]);

  // Foreground notification handler — show an in-app Alert with a "View" button
  useEffect(() => {
    if (!user) return;
    const unsubscribe = setupForegroundHandler(({ event_id, title, body }) => {
      Alert.alert(title, body, [
        { text: 'Dismiss', style: 'cancel' },
        {
          text: 'View',
          onPress: () => { if (event_id) navigateToAlert(event_id); },
        },
      ]);
    });
    return unsubscribe;
  }, [user]);

  // Background → foreground: notification tap
  useEffect(() => {
    if (!user) return;
    const unsubscribe = onNotificationOpenedApp(eventId => {
      navigateToAlert(eventId);
    });
    return unsubscribe;
  }, [user]);

  // Quit state → app opened by notification tap
  useEffect(() => {
    if (!user) return;
    getInitialNotificationEventId().then(eventId => {
      if (eventId) navigateToAlert(eventId);
    }).catch(() => {});
  }, [user]);

  // Reset push flag on logout so next login re-registers
  function handleLogout() {
    pushRegistered.current = false;
    setUser(null);
  }

  return (
    <SafeAreaProvider>
      {restoring ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator />
        </View>
      ) : user ? (
        <AppNavigator user={user} onLogout={handleLogout} />
      ) : (
        <LoginScreen onLogin={setUser} />
      )}
    </SafeAreaProvider>
  );
}
