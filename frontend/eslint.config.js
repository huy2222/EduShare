import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'

export default defineConfig([
  globalIgnores([
    '**/node_modules/**', '**/dist/**', '**/build/**', '**/coverage/**',
    '**/.vite/**', '**/ci-reports/**', '**/generated/**',
  ]),
  {
    files: ['**/*.{js,jsx,cjs}'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'all' }],
      'no-undef': 'error',
    },
  },
  {
    // Vitest uses jsdom and imports its test APIs explicitly.
    files: ['src/**/*.{js,jsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    files: ['vite.config*.js', 'eslint.config.js', '**/*.cjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // Playwright evaluate callbacks run in the browser, outside the Node process.
    files: ['.figma/visual-qa.cjs'],
    languageOptions: { globals: { document: 'readonly', window: 'readonly', getComputedStyle: 'readonly' } },
  },
])
