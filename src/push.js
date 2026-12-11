/**
 * Firebase Cloud Messaging helpers.
 *
 * Requires @react-native-firebase/app and @react-native-firebase/messaging.
 * Android: place google-services.json in android/app/
 * iOS:     place GoogleService-Info.plist in ios/
 *
 * Usage:
 *   import { registerPushToken, setupForegroundHandler } from './push';
 */
import { PermissionsAndroid, Platform } from 'react-native';

let messaging = null;

function getMessaging() {
  if (!messaging) {
    try {
      messaging = require('@react-native-firebase/messaging').default;
    } catch {
      return null;
    }
  }
  return messaging;
}

/**
 * Request permission, get FCM token, and register it with the backend.
 * Call this once after the user has logged in.
 * @param {function} registerDeviceFn - api.registerDevice
 */
export async function registerPushToken(registerDeviceFn) {
  const fcm = getMessaging();
  if (!fcm) return;

  try {
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (permission !== PermissionsAndroid.RESULTS.GRANTED) return;
    }
    const authStatus = await fcm().requestPermission();
    const granted =
      authStatus === fcm.AuthorizationStatus.AUTHORIZED ||
      authStatus === fcm.AuthorizationStatus.PROVISIONAL;
    if (!granted) return;

    const token = await fcm().getToken();
    if (!token) return;

    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    await registerDeviceFn(token, platform);
  } catch {
    // push registration failure must never break login flow
  }
}

/**
 * Show an in-app alert for foreground notifications.
 * Returns the unsubscribe function — call it in a useEffect cleanup.
 * @param {function} onNotification - called with { event_id, type, title, body }
 */
export function setupForegroundHandler(onNotification) {
  const fcm = getMessaging();
  if (!fcm) return () => {};

  return fcm().onMessage(async remoteMessage => {
    const eventId = remoteMessage.data?.event_id;
    const type = remoteMessage.data?.type;
    const title = remoteMessage.notification?.title || 'Alert';
    const body = remoteMessage.notification?.body || '';
    onNotification({ event_id: eventId, type, title, body });
  });
}

/**
 * Register a background/quit-state message handler.
 * Must be called outside of any React component (in index.js).
 */
export function registerBackgroundHandler() {
  const fcm = getMessaging();
  if (!fcm) return;
  fcm().setBackgroundMessageHandler(async () => {});
}

/**
 * Returns the event_id from a notification that opened the app from quit/background state.
 * Call once on app launch inside a useEffect.
 */
export async function getInitialNotificationEventId() {
  const fcm = getMessaging();
  if (!fcm) return null;
  const remoteMessage = await fcm().getInitialNotification();
  return remoteMessage?.data?.event_id || null;
}

/**
 * Subscribe to notification-opened events while the app is in background (not quit).
 * Returns the unsubscribe function.
 * @param {function} onEventId - called with event_id string
 */
export function onNotificationOpenedApp(onEventId) {
  const fcm = getMessaging();
  if (!fcm) return () => {};
  return fcm().onNotificationOpenedApp(remoteMessage => {
    const eventId = remoteMessage?.data?.event_id;
    if (eventId) onEventId(eventId);
  });
}
