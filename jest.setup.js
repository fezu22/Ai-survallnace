jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
  getAllKeys: jest.fn(),
  multiGet: jest.fn(),
  multiSet: jest.fn(),
  multiRemove: jest.fn(),
}), { virtual: true });

// Mock Firebase messaging — not available in Jest environment
jest.mock('@react-native-firebase/messaging', () => {
  const AuthorizationStatus = { AUTHORIZED: 1, PROVISIONAL: 2, DENIED: 0, NOT_DETERMINED: -1 };
  const mockMessaging = () => ({
    requestPermission: jest.fn().mockResolvedValue(AuthorizationStatus.AUTHORIZED),
    getToken: jest.fn().mockResolvedValue('mock-fcm-token'),
    onMessage: jest.fn().mockReturnValue(() => {}),
    onNotificationOpenedApp: jest.fn().mockReturnValue(() => {}),
    getInitialNotification: jest.fn().mockResolvedValue(null),
    setBackgroundMessageHandler: jest.fn(),
  });
  mockMessaging.AuthorizationStatus = AuthorizationStatus;
  return { default: mockMessaging };
}, { virtual: true });

// Mock react-native-video
jest.mock('react-native-video', () => 'Video', { virtual: true });
