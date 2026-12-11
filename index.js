/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import { registerBackgroundHandler } from './src/push';

// Must be called before AppRegistry — handles FCM messages in background/quit state
registerBackgroundHandler();

AppRegistry.registerComponent(appName, () => App);
