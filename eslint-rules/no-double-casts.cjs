const noDoubleCastRule = [
  {
    selector:
      "TSAsExpression[expression.type='TSAsExpression'][expression.typeAnnotation.type='TSUnknownKeyword']",
    message:
      'Do not cast through `as unknown as`. Use the generated API types (or fix the declared type) so the compiler checks the shape.',
  },
  {
    selector: "TSAsExpression[typeAnnotation.type='TSNeverKeyword']",
    message:
      'Do not cast to `never`. Use the generated API types (or fix the declared type) so the compiler checks the shape.',
  },
];

const testFileGlobs = [
  '**/*.test.*',
  '**/*.spec.*',
  '**/*.integration.*',
  '**/test/**',
  '**/tests/**',
  '**/__tests__/**',
  '**/__mocks__/**',
  '**/e2e/**',
];

const noDoubleCasts = {
  files: ['**/*.{ts,tsx}'],
  ignores: testFileGlobs,
  rules: {
    'no-restricted-syntax': ['error', ...noDoubleCastRule],
  },
};

module.exports = { noDoubleCastRule, noDoubleCasts };
