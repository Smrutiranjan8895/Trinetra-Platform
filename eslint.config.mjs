import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      'playwright-report/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Zone Isolation Rule 1: Verification server must never import from ballot-service or client,
  // and only server/src/db/verification.ts may import better-sqlite3.
  {
    files: ['server/**/*.ts'],
    ignores: ['server/src/db/verification.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/ballot-service/**', '../ballot-service/*', '../../ballot-service/*'],
              message: 'Zone isolation violation: server cannot import from ballot-service.',
            },
            {
              group: ['**/client/**'],
              message: 'Server cannot import from client.',
            },
          ],
          paths: [
            {
              name: 'better-sqlite3',
              message: 'Only server/src/db/verification.ts may open verification.db.',
            },
          ],
        },
      ],
    },
  },
  // Zone Isolation Rule 2: Ballot service must never import from server or client,
  // and only ballot-service/src/db/ballot.ts may import better-sqlite3.
  {
    files: ['ballot-service/**/*.ts'],
    ignores: ['ballot-service/src/db/ballot.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/server/**', '../server/*', '../../server/*'],
              message: 'Zone isolation violation: ballot-service cannot import from server.',
            },
            {
              group: ['**/client/**'],
              message: 'Ballot service cannot import from client.',
            },
          ],
          paths: [
            {
              name: 'better-sqlite3',
              message: 'Only ballot-service/src/db/ballot.ts may open ballot.db.',
            },
          ],
        },
      ],
    },
  },
  // Zone Isolation Rule 3: Client must never import server or ballot-service internals.
  {
    files: ['client/**/*.ts', 'client/**/*.tsx'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/server/**', '**/ballot-service/**'],
              message: 'Client may only import shared contracts, never server or ballot-service code.',
            },
          ],
        },
      ],
    },
  },
  prettierConfig,
);
