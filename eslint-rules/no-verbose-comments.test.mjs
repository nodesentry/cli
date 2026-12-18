import { RuleTester } from 'eslint';

import verboseComments from './no-verbose-comments.cjs';

const { rules } = verboseComments;

const ruleTester = new RuleTester();

ruleTester.run('no-verbose-comments', rules['no-verbose-comments'], {
  valid: [
    'const a = 1;',
    '// The vendor derives this from the start and end dates and rejects writes to it.\nconst a = 1;',
    '// Not idempotent - the vendor ignores Idempotency-Key.\n// A retry creates a duplicate request.\nconst a = 1;',
    '/** Cents, not dollars. */\nconst a = 1;',
    "const url = 'https://api.example.com';",
    '// eslint-disable-next-line no-unused-vars\nconst a = 1;',
    '// prettier-ignore\nconst a = 1;',
    '// A short note.\nconst a = 1;\n// Another short note.\nconst b = 2;',
    '#!/usr/bin/env node\n// A one-line note under a shebang.\n// A second line is still fine.\nconst a = 1;',
    '/** @license https://example.test/license */\nconst a = 1;',
    '/**\n * @license\n * https://example.test/license\n * Apache-2.0\n */\nconst a = 1;',
    '// maybe 12 3000 records are affected.\nconst a = 1;',
    '// The marker 1234 is not a date.\nconst a = 1;',
  ],
  invalid: [
    {
      code: '// one\n// two\n// three\nconst a = 1;',
      errors: [{ messageId: 'tooLong', line: 3 }],
    },
    {
      code: '/**\n * one\n * two\n * three\n */\nconst a = 1;',
      errors: [{ messageId: 'tooLong', line: 4 }],
    },
    {
      code: '// one\n// two\n// three\n// four\n// five\nconst a = 1;',
      errors: [{ messageId: 'tooLong', line: 3 }],
    },
    {
      code: '// Rates verified live 2026-08-02.\nconst a = 1;',
      errors: [{ messageId: 'banned' }],
    },
    {
      code: '// Grid filed Jan 1, 1999.\nconst a = 1;',
      errors: [{ messageId: 'banned' }],
    },
    {
      code: '// Grid filed january 1, 2024.\nconst a = 1;',
      errors: [{ messageId: 'banned' }],
    },
    {
      code: '// Superseded Aug 2026.\nconst a = 1;',
      errors: [{ messageId: 'banned' }],
    },
    {
      code: '// Confirmed with the vendor.\nconst a = 1;',
      errors: [{ messageId: 'banned' }],
    },
    {
      code: '// See https://example.com/thing for the grid.\nconst a = 1;',
      errors: [{ messageId: 'banned' }],
    },
    {
      code: '// Behaviour changed in PR #2845.\nconst a = 1;',
      errors: [{ messageId: 'banned' }],
    },
    {
      code: '// It throws "plan slug does not match the order" here.\nconst a = 1;',
      errors: [{ messageId: 'banned' }],
    },
    {
      code: 'const a = 1; // set 2026-08-19 after the vendor replied',
      errors: [{ messageId: 'banned' }],
    },
  ],
});

console.log('no-verbose-comments: all cases pass');
