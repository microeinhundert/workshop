import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, it } from 'vite-plus/test';

// RuleTester reports each case through these hooks; Vitest's own describe and it make every case a test.
Object.assign(RuleTester, { describe, it });

/**
 * Runs Oxlint rule cases as Vitest tests, parsing every case as TypeScript.
 */
export const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });

/**
 * Runs Oxlint rule cases as Vitest tests with the default parser options, which read cases as JavaScript.
 */
export const scriptRuleTester = new RuleTester();
