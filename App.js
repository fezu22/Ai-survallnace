import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import LoginScreen from './src/screens/LoginScreen';
import AppNavigator from './src/navigation/index';
import { restoreSession, setSessionExpiredHandler } from './src/api';

export default function App() {
  const [user, setUser] = useState(null);
  const [restoring, setRestoring] = useState(true);
  useEffect(() => {
    let active = true;
    setSessionExpiredHandler(() => { if (active) setUser(null); });
    restoreSession().then(value => { if (active) setUser(value); })
      .catch(() => {}).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; setSessionExpiredHandler(null); };
  }, []);
  return (
    <SafeAreaProvider>
      {restoring ? <View><ActivityIndicator /></View> : user
        ? <AppNavigator user={user} onLogout={() => setUser(null)} />
        : <LoginScreen onLogin={setUser} />}
    </SafeAreaProvider>
  );
}
