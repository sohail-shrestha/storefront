import { base } from '@storefront/config/eslint'

// Admin app: use the same base TS rules.
// Vue SFCs are type-checked by vue-tsc (typecheck script).
// Rules relaxed here for the same reasons as apps/api (Pinia/Vue internals).
export default [
  ...base,
  {
    rules: {
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/restrict-template-expressions': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'warn',
    },
  },
  {
    // Skip Vue SFC files from ESLint — they are covered by vue-tsc typecheck
    ignores: ['**/*.vue'],
  },
]
