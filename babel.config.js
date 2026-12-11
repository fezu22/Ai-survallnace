const isTest = process.env.NODE_ENV === 'test';

module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: isTest ? [] : [
    ['module:react-native-dotenv', {
      moduleName: 'process.env',
      path: '.env',
      safe: false,
      allowUndefined: true,
    }],
  ],
};
