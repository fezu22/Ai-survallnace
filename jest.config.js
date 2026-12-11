const preset = require('@react-native/jest-preset/jest-preset');

// Keep the React Native preset's layout support and transform these libraries too.
const additionalPackages = [
  '@react-navigation/',
  '@react-native-async-storage/',
  'react-native-screens/',
  'react-native-safe-area-context/',
  'react-native-gesture-handler/',
  'react-native-reanimated/',
];

module.exports = {
  preset: '@react-native/jest-preset',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  transformIgnorePatterns: preset.transformIgnorePatterns.map(pattern =>
    pattern.replace('node_modules/(?!', `node_modules/(?!${additionalPackages.join('|')}|`),
  ),
};
