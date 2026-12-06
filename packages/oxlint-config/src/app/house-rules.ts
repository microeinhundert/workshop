import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The house rules (the `house` plugin, `src/app/house-plugin.ts`), every one enabled as an error.
 */
export const HOUSE_RULES: NonNullable<OxlintConfig['rules']> = {
  'house/child-named-messages': 'error',
  'house/command-in-issuer-file': 'error',
  'house/component-file-kind': 'error',
  'house/component-name-prefix': 'error',
  'house/component-props-doc': 'error',
  'house/consistent-service-definition': 'error',
  'house/controlled-value-needs-input': 'error',
  'house/declared-dependencies': 'error',
  'house/dictionary-type-alias': 'error',
  // Enabled for tests below, where the case tables are.
  'house/each-object-rows': 'off',
  'house/effect-fn-span-name': 'error',
  'house/effect-ui-test-file-kind': 'error',
  'house/failure-module-name': 'error',
  'house/log-event-name': 'error',
  'house/member-doc-on-member': 'error',
  'house/no-array-destructuring': 'error',
  'house/no-array-filter-map': 'error',
  'house/no-array-index-read': 'error',
  'house/no-array-length-comparison': 'error',
  'house/no-as-const': 'error',
  'house/no-awaited-stream-cancel': 'error',
  'house/no-bare-layer-provide': 'error',
  'house/no-byte-arithmetic': 'error',
  'house/no-catch-cause': 'error',
  'house/no-chained-type-assertions': 'error',
  'house/no-changed-after-loaded': 'error',
  'house/no-classnames-in-class': 'error',
  'house/no-conditional-empty-object-spread': 'error',
  'house/no-detached-effect-run': 'error',
  'house/no-discarded-failure-cause': 'error',
  'house/no-discarded-option-map': 'error',
  'house/no-dom-outside-primitives': 'error',
  'house/no-duration-string': 'error',
  // Enabled for source below; a test or an example names the tools its calls use.
  'house/no-effect-fn-pipe': 'error',
  'house/no-effect-gen-wrapper': 'error',
  'house/no-effect-number-globals': 'error',
  'house/no-effect-promise': 'error',
  'house/no-effect-run-in-components': 'error',
  'house/no-encoded-failure-cause': 'error',
  // Enabled for tests below; source code wraps only a Promise that cannot reject in `Effect.promise`.
  'house/no-expected-promise-defect': 'off',
  'house/no-fork-in-layer': 'error',
  'house/no-ignored-timeout-option': 'error',
  'house/no-immediate-data-last-call': 'error',
  'house/no-import-in-page-function': 'error',
  'house/no-inline-codec': 'error',
  'house/no-inline-parameter-types': 'error',
  'house/no-instanceof': 'error',
  'house/no-interpolated-json': 'error',
  'house/no-invisible-spaces': 'error',
  'house/no-known-value-widening': 'error',
  'house/no-live-clock-in-effect-tests': 'error',
  'house/no-long-boolean-expression': 'error',
  'house/no-loops': 'error',
  'house/no-manual-effect-error-tag': 'error',
  'house/no-manual-scope-transfer': 'error',
  // Enabled for source below; a test may take a permit by hand to hold a semaphore while it checks a waiter.
  'house/no-manual-semaphore-permits': 'off',
  'house/no-manual-tag-comparison': 'error',
  'house/no-manual-tagged-construction': 'error',
  'house/no-module-mocking': 'error',
  // Enabled for tests below; an entry point or a configuration module runs its effect as it loads.
  'house/no-module-scope-run': 'off',
  'house/no-mutation': 'error',
  'house/no-number-constructor': 'error',
  'house/no-object-parameters': 'error',
  'house/no-option-in-filter-map': 'error',
  'house/no-optional-undefined': 'error',
  // Enabled for tests below; only a test opens a `layer(…)` block of `@effect/vitest`.
  'house/no-per-test-layer-timeout': 'off',
  'house/no-pipe-flat-map': 'error',
  // Off until the seven inits it reports name their seeds `initial…` or key the child (#603).
  'house/no-prop-copy-in-init': 'error',
  'house/no-raw-child-process-spawn': 'error',
  'house/no-re-export': 'error',
  'house/no-reduce-accumulator-copy': 'error',
  'house/no-redundant-suspend': 'error',
  'house/no-redundant-test-services': 'error',
  'house/no-reflect-apply': 'error',
  'house/no-reflect-get': 'error',
  'house/no-rename-alias': 'error',
  'house/no-return-ternary': 'error',
  'house/no-return-type': 'error',
  'house/no-runtime-typeof': 'error',
  'house/no-satisfies-without-as-const': 'error',
  // Enabled for tests below; only a test renders a scene.
  'house/no-scene-start': 'off',
  'house/no-schema-optional': 'error',
  'house/no-sensitive-log-annotations': 'error',
  'house/no-service-constructor-imports': 'error',
  'house/no-shape-in-symbol-names': 'error',
  // Enabled for tests below; only a test reads the test console.
  'house/no-shared-console-reads': 'off',
  'house/no-shared-memory-history': 'error',
  'house/no-skeleton-components': 'error',
  'house/no-spread-view-children': 'error',
  // Enabled for source below; the tests' SQLite stand-in for the database implements `atomically` with a transaction.
  'house/no-sql-transaction': 'off',
  'house/no-swallowed-config-error': 'error',
  'house/no-swallowed-file-system-error': 'error',
  // Enabled for source below; a test or a tool may throw where a foreign API asks for it.
  'house/no-throw': 'off',
  // Enabled for tests below; source code catches through Effect's typed errors under its own rules.
  'house/no-try-catch-in-tests': 'off',
  'house/no-unbound-failure-make': 'error',
  // Enabled for source below; a test builds a pattern from its own data, and a bad one fails the test, not a user.
  'house/no-unchecked-dynamic-regexp': 'off',
  'house/no-unit-named-span-constant': 'error',
  'house/no-unknown-assertion-type': 'error',
  'house/no-unknown-parameters': 'error',
  'house/no-unknown-returns': 'error',
  'house/no-unknown-type-aliases': 'error',
  'house/no-unsafe-dictionary-type': 'error',
  // A byte size becomes a number of bytes for an API that takes one (`house/no-byte-arithmetic`); the conversion throws
  // only above `Number.MAX_SAFE_INTEGER` bytes (8 PiB), which a size constant or a size bounded with `ByteSize.min`
  // never reaches. A size read from outside goes through `ByteSize.toNumber`, an `Option`.
  'house/no-unsafe-effect-apis': [
    'error',
    {
      allow: ['ByteSize.toNumberUnsafe'],
    },
  ],
  'house/no-untyped-option-none-fallback': 'error',
  'house/no-url-constructor': 'error',
  'house/no-variadic-callback': 'error',
  // Enabled for tests below; source has no spies to ban.
  'house/no-vitest-spies': 'off',
  'house/no-widen-then-assert': 'error',
  'house/one-component-per-file': 'error',
  'house/package-layout': 'error',
  'house/page-placement': 'error',
  'house/past-tense-messages': 'error',
  'house/pick-captured-context': 'error',
  'house/prefer-array-difference': 'error',
  'house/prefer-array-sort-with': 'error',
  'house/prefer-chai-assert': 'error',
  'house/prefer-contains-with': 'error',
  'house/prefer-controlled-form-value': 'error',
  'house/prefer-effect-is-success': 'error',
  'house/prefer-effect-match': 'error',
  'house/prefer-flat-map-nullish': 'error',
  'house/prefer-function-constant': 'error',
  'house/prefer-kit-form': 'error',
  'house/prefer-lift-throwable': 'error',
  'house/prefer-lookup-table': 'error',
  'house/prefer-match-status': 'error',
  'house/prefer-mutable-ref-step': 'error',
  'house/prefer-non-empty-element': 'error',
  'house/prefer-nullish-predicate': 'error',
  'house/prefer-number-step': 'error',
  'house/prefer-pipe': 'error',
  'house/prefer-predicate-callback': 'error',
  'house/prefer-predicate-combinators': 'error',
  'house/prefer-predicate-guard': 'error',
  'house/prefer-predicate-type': 'error',
  'house/prefer-record-is-empty': 'error',
  'house/prefer-string-concat': 'error',
  'house/prefer-string-emptiness': 'error',
  'house/prefer-string-match': 'error',
  'house/prefer-struct-assign': 'error',
  'house/prefer-tagged-enum': 'error',
  'house/prefer-top-level-await': 'error',
  'house/readonly-types': 'error',
  'house/redacted-secret-config': 'error',
  'house/require-block-comments': 'error',
  'house/require-branded-ids': 'error',
  'house/require-child-process-extend-env': 'error',
  'house/require-child-process-force-kill': 'error',
  'house/require-child-process-stdin': 'error',
  'house/require-multiline-objects': 'error',
  'house/require-readable-spacing': 'error',
  'house/require-safety-comment-for-type-assertion': 'error',
  'house/require-service-of': 'error',
  'house/require-unindent': 'error',
  'house/result-function-name': 'error',
  'house/router-subscription-in-root': 'error',
  'house/service-binding-name': 'error',
  // Enabled for tests below.
  'house/single-top-level-suite': 'off',
  'house/tagged-error-reason-union': 'error',
  'house/test-host-beneath-app-layers': 'error',
  'house/ui-definition-name': 'error',
  'house/ui-schema-type-name': 'error',
  'house/view-function-case': 'error',
  'house/view-function-options': 'error',
  'house/vitest-environment-first': 'error',
};

/**
 * Where a house rule does not apply, each with its reason.
 */
export const HOUSE_RULE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // Source.
    files: ['src/**'],
    rules: {
      'house/no-manual-semaphore-permits': 'error',
      'house/no-sql-transaction': 'error',
      'house/no-throw': 'error',
      'house/no-unchecked-dynamic-regexp': 'error',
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
      // A test runs foreign callbacks of its stubs itself and awaits the Worker's Promises; a rejection fails the test.
      'house/no-detached-effect-run': 'off',
      // A test reads the markup its view rendered, and a browser suite drives the document it mounts in.
      'house/no-dom-outside-primitives': 'off',
      // An unexpected rejection becomes a defect that fails the test; one the test expects goes through `tryPromise`.
      'house/no-effect-promise': 'off',
      'house/no-expected-promise-defect': 'error',
      // A test builds the codec of the one value it encodes or decodes where it reads best.
      'house/no-inline-codec': 'off',
      'house/no-module-scope-run': 'error',
      'house/no-per-test-layer-timeout': 'error',
      'house/no-scene-start': 'error',
      'house/no-shared-console-reads': 'error',
      'house/no-try-catch-in-tests': 'error',
      'house/no-vitest-spies': 'error',
      // A test host or a stand-in component sits beside the hosts and components of the suite it serves.
      'house/one-component-per-file': 'off',
      // `house/no-try-catch-in-tests` bans every `try` in a test, this shape included.
      'house/prefer-lift-throwable': 'off',
      // Test helpers take fixture ids as literals and brand them where they build the value under test.
      'house/require-branded-ids': 'off',
      'house/single-top-level-suite': 'error',
    },
  },
];
