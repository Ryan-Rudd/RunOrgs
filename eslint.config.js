import ts from 'typescript-eslint'
export default [
  { ignores: ['dist*/**', 'release/**', 'qa/**', 'test-results/**'] },
  ...ts.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
    },
  },
]
