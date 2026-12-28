import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply, each with its reason.
 */
export const HOUSE_RULE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // Source.
    files: ['src/**'],
    rules: {
      'house/no-manual-semaphore-permits': 'error',
      'house/no-predicate-is-error': 'error',
      'house/no-sql-transaction': 'error',
      'house/no-throw': 'error',
      'house/no-unchecked-dynamic-regexp': 'error',
      'house/require-process-grace-constant': 'error',
      'house/require-pubsub-shutdown': 'error',
      'house/vendor-module-name': 'error',
    },
  },
  {
    // Tests and a package's own tooling and scripts: a process they start gets the grace of effect-kit as source does.
    // `@microeinhundert/oxlint-config` cannot import effect-kit, which it lints, and states its own exemption.
    files: ['scripts/**', 'tests/**', 'tooling/**'],
    rules: {
      'house/require-process-grace-constant': 'error',
    },
  },
  {
    // Tests.
    files: ['tests/**'],
    rules: {
      // A suite defines its stand-in components beside the cases that mount them, named for the part they play, not for
      // the suite's module.
      'house/component-file-kind': 'off',
      'house/component-name-prefix': 'off',
      'house/each-object-rows': 'error',
      'house/no-chai-failure-comparison': 'error',
      // A test runs foreign callbacks of its stubs itself and awaits the Worker's Promises; a rejection fails the test.
      'house/no-detached-effect-run': 'off',
      // A test reads the markup its view rendered, and a browser suite drives the document it mounts in.
      'house/no-dom-outside-primitives': 'off',
      // An unexpected rejection becomes a defect that fails the test; one the test expects goes through `tryPromise`.
      'house/no-effect-promise': 'off',
      'house/no-exit-failure-assertion': 'error',
      'house/no-expected-promise-defect': 'error',
      // A test builds the codec of the one value it encodes or decodes where it reads best.
      'house/no-inline-codec': 'off',
      'house/no-module-scope-run': 'error',
      'house/no-per-test-layer-timeout': 'error',
      'house/no-scene-start': 'error',
      'house/no-shared-console-reads': 'error',
      'house/no-try-catch-in-tests': 'error',
      // A test reads a number from the text it wrote itself, and one of a codec's own behaviour names the codec.
      'house/no-unchecked-number-text': 'off',
      'house/no-vitest-spies': 'error',
      // A test host or a stand-in component sits beside the hosts and components of the suite it serves.
      'house/one-component-per-file': 'off',
      // `house/no-try-catch-in-tests` bans every `try` in a test, this shape included.
      'house/prefer-lift-throwable': 'off',
      // Test helpers take fixture ids as literals and brand them where they build the value under test.
      'house/require-branded-ids': 'off',
      'house/require-plain-command-runs': 'error',
      'house/single-top-level-suite': 'error',
    },
  },
  {
    // Stories, wherever a package keeps them.
    files: ['**/*.stories.tsx'],
    rules: {
      'house/named-story-steps': 'error',
    },
  },
];
