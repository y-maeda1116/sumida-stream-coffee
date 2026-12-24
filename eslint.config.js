import js from '@eslint/js';
import tseslint from 'typescript-eslint';
// security-base の共通設定。直すときは security-base 側を直して写し直す
import securityBase from './configs/eslint.config.base.mjs';

export default [
  ...securityBase,
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: ['dist/', 'node_modules/', 'test-results/', 'playwright-report/'],
  },
  {
    // Solid は `let el; <div ref={el} />` の ref をコンパイラが代入するため、ESLint 10 の
    // no-unassigned-vars が誤検知する。
    files: ['src/**/*.tsx'],
    rules: { 'no-unassigned-vars': 'off' },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
      },
    },
  },
];
