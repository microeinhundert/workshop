import { RuleTester } from 'vite-plus/lint/plugins-dev';

/**
 * Runs Oxlint rule cases as Vitest tests (RuleTester picks up the global `describe` and `it` that `test.globals` installs), parsing every case as a TypeScript module with the ECMAScript globals,
 * as the Studio sources are linted.
 */
export const ruleTester = new RuleTester({
  languageOptions: {
    env: {
      builtin: true,
    },
    parserOptions: {
      lang: 'ts',
    },
    sourceType: 'module',
  },
});

/**
 * Runs Oxlint rule cases as Vitest tests with the default parser options, which read cases as JavaScript.
 */
export const scriptRuleTester = new RuleTester();
