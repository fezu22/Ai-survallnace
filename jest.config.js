const preset = require('@react-native/jest-preset/jest-preset');

const additionalPackages = [
  '@react-navigation/',
  '@react-native-async-storage/',
  '@react-native-firebase/',
  'react-native-screens/',
  'react-native-safe-area-context/',
  'react-native-gesture-handler/',
  'react-native-reanimated/',
  'react-native-dotenv/',
];

module.exports = {
  preset: '@react-native/jest-preset',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  transformIgnorePatterns: preset.transformIgnorePatterns.map(pattern =>
    pattern.replace('node_modules/(?!', `node_modules/(?!${additionalPackages.join('|')}|`),
  ),
  moduleNameMapper: {
    // Handle process.env from react-native-dotenv in tests
    '^process$': '<rootDir>/__mocks__/process.js',
  },
};
