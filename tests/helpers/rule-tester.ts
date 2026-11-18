import type { Rule } from 'vite-plus/lint/plugins';
import { RuleTester } from 'vite-plus/lint/plugins-dev';

/**
 * Lints TypeScript modules with the ECMAScript globals, as the Studio sources are linted.
 */
const TYPESCRIPT_TESTER = new RuleTester({ languageOptions: { env: { builtin: true }, parserOptions: { lang: 'ts' }, sourceType: 'module' } });

/**
 * Runs a custom lint rule over valid and invalid TypeScript cases, failing on the first case whose reports or fixes
 * differ from the expectation.
 */
export const expectRule = (name: string, rule: Rule, cases: RuleTester.TestCases) => {
  TYPESCRIPT_TESTER.run(name, rule, cases);
};
