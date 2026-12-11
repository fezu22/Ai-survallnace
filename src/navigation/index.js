import React from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AlertListScreen   from '../screens/AlertListScreen';
import AlertDetailScreen from '../screens/AlertDetailScreen';
import SettingsScreen    from '../screens/SettingsScreen';

export const navigationRef = createNavigationContainerRef();
let pendingEventId = null;

export function navigateToAlert(eventId) {
  if (navigationRef.isReady()) {
    navigationRef.navigate('AlertDetail', { eventId });
  } else {
    pendingEventId = eventId;
  }
}

const Stack = createNativeStackNavigator();

export default function AppNavigator({ user, onLogout }) {
  return (
    <NavigationContainer ref={navigationRef} onReady={() => {
      if (pendingEventId) {
        const eventId = pendingEventId;
        pendingEventId = null;
        navigateToAlert(eventId);
      }
    }}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="AlertList">
          {props => <AlertListScreen {...props} user={user} onLogout={onLogout} />}
        </Stack.Screen>
        <Stack.Screen name="AlertDetail" component={AlertDetailScreen} />
        <Stack.Screen name="Settings"    component={SettingsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
