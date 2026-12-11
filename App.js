import React, { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import LoginScreen  from './src/screens/LoginScreen';
import AppNavigator from './src/navigation/index';

export default function App() {
  const [user, setUser] = useState(null);

  if (!user) {
    return (
      <SafeAreaProvider>
        <LoginScreen onLogin={setUser} />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <AppNavigator user={user} onLogout={() => setUser(null)} />
    </SafeAreaProvider>
  );
}
