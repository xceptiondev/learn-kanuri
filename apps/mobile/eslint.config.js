// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const security = require('eslint-plugin-security');

module.exports = defineConfig([
  expoConfig,
  security.configs.recommended,
  {
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }], // no PII-prone logging (SPEC §6.6)
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      // Importing the icon library's main entry pulls in every icon (~2.3 MB): use src/ui/icons.ts.
      'no-restricted-imports': ['error', { paths: [{ name: 'lucide-react-native', message: 'Import icons from src/ui/icons instead.', allowTypeImports: true }] }],
    },
  },
  {
    files: ['src/ui/icons.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['**/__tests__/**', '**/test-utils/**'],
    // Jest mocks must be declared before imports and often need require().
    rules: { 'security/detect-non-literal-fs-filename': 'off', 'no-console': 'off', '@typescript-eslint/no-require-imports': 'off', 'import/first': 'off' },
  },
  { ignores: ['dist/*', '.expo/*', 'coverage/*', 'babel.config.js', 'metro.config.js', 'tailwind.config.js'] },
]);
