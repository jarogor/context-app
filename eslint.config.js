
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import svelte from 'eslint-plugin-svelte';
import svelteParser from 'svelte-eslint-parser';
import globals from 'globals';
import ts from 'typescript-eslint';

const IGNORES = [
  'dist/**',
  'node_modules/**',
  'target/**',
  'src-tauri/**',
  'src-wasm-plugins/**/target/**',
  '_tmp/**',
  'dev_data/**',
  'src-tauri/resources/plugins/**',
  'src-tauri/resources/base-plugins/**',
  'src-wasm-plugins/*/viewer/**',
  'schemas/**',
];

export default [
  { ignores: IGNORES },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs.recommended,
  prettier,
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parserOptions: {
        extraFileExtensions: ['.svelte'],
      },
    },
  },
  {
    files: ['**/*.svelte'],
    languageOptions: {
      parserOptions: {
        parser: ts.parser,
      },
    },
  },
  {
    files: ['**/*.svelte.ts'],
    languageOptions: {
      parser: svelteParser,
      parserOptions: {
        parser: ts.parser,
      },
    },
  },
  {
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'after-used',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'none',
        },
      ],
      '@typescript-eslint/no-unused-expressions': 'error',
      'no-unreachable': 'error',
      'no-constant-condition': 'error',
      'no-self-assign': 'error',
      'no-unused-private-class-members': 'error',
    },
  },
  {
    rules: {
      'svelte/prefer-svelte-reactivity': 'off',
      'svelte/require-each-key': 'off',
      'svelte/no-at-html-tags': 'off',
      'svelte/prefer-writable-derived': 'off',
      'svelte/no-useless-children-snippet': 'off',
    },
  },
];
