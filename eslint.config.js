const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');

/** Flat ESLint config: Expo rules first, Prettier formatting rules last (so they win on conflicts). */
module.exports = [
  ...expoConfig,
  prettierConfig,
  {
    // Node scripts (icon generation) run outside React Native.
    files: ['scripts/**'],
    languageOptions: {
      globals: {
        Buffer: 'readonly',
        console: 'readonly',
        process: 'readonly',
      },
    },
  },
  {
    ignores: [
      'node_modules/**',
      '.expo/**',
      'dist/**',
      'web-build/**',
      'android/**',
      'ios/**',
      'expo-env.d.ts',
    ],
  },
];
