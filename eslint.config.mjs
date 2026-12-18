import js from '@eslint/js';
import tseslint from 'typescript-eslint';

import { noDoubleCasts } from './eslint-rules/no-double-casts.cjs';
import verboseComments from './eslint-rules/no-verbose-comments.cjs';

export default tseslint.config(
  { ignores: ['node_modules/**', 'dist/**', 'coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-empty': ['error', { allowEmptyCatch: false }],
    },
  },
  {
    files: ['**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../*', '../**'],
              message:
                "Import from src/ through the '~/' alias (e.g. '~/config') instead of a '../' parent path.",
            },
            {
              regex: '^\\.{1,2}/.*\\.[cm]?[jt]sx?$',
              message:
                'Drop the file extension: imports resolve through Bundler resolution.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.ts'],
    plugins: { local: verboseComments },
    rules: { 'local/no-verbose-comments': 'error' },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: { complexity: ['error', 20] },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { module: 'writable', require: 'readonly' },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['**/*.mjs', 'scripts/**'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
  { ...noDoubleCasts, basePath: import.meta.dirname },
);
