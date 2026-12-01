import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The Studio's house rules (the `studio` plugin, `src/app/studio-plugin.ts`), every one enabled as an error.
 */
export const HOUSE_RULES: NonNullable<OxlintConfig['rules']> = {
  'studio/child-named-messages': 'error',
  'studio/command-in-issuer-file': 'error',
  'studio/component-file-kind': 'error',
  'studio/component-name-prefix': 'error',
  'studio/component-props-doc': 'error',
  'studio/consistent-service-definition': 'error',
  'studio/controlled-value-needs-input': 'error',
  'studio/declared-dependencies': 'error',
  'studio/dictionary-type-alias': 'error',
  // Enabled for tests below, where the case tables are.
  'studio/each-object-rows': 'off',
  'studio/effect-fn-span-name': 'error',
  'studio/effect-ui-test-file-kind': 'error',
  'studio/failure-module-name': 'error',
  'studio/log-event-name': 'error',
  'studio/no-array-destructuring': 'error',
  'studio/no-array-filter-map': 'error',
  'studio/no-array-length-comparison': 'error',
  'studio/no-as-const': 'error',
  'studio/no-awaited-stream-cancel': 'error',
  'studio/no-byte-arithmetic': 'error',
  'studio/no-catch-cause': 'error',
  'studio/no-chained-type-assertions': 'error',
  'studio/no-changed-after-loaded': 'error',
  'studio/no-classnames-in-class': 'error',
  'studio/no-conditional-empty-object-spread': 'error',
  'studio/no-detached-effect-run': 'error',
  'studio/no-discarded-failure-cause': 'error',
  'studio/no-discarded-option-map': 'error',
  'studio/no-dom-outside-primitives': 'error',
  'studio/no-duration-string': 'error',
  // Enabled for source below; a test or an example names the tools its calls use.
  'studio/no-editing-tools-copy': 'off',
  'studio/no-effect-fn-pipe': 'error',
  'studio/no-effect-gen-wrapper': 'error',
  'studio/no-effect-number-globals': 'error',
  'studio/no-effect-promise': 'error',
  'studio/no-effect-run-in-components': 'error',
  'studio/no-encoded-failure-cause': 'error',
  // Enabled for tests below; source code wraps only a Promise that cannot reject in `Effect.promise`.
  'studio/no-expected-promise-defect': 'off',
  'studio/no-fork-in-layer': 'error',
  'studio/no-immediate-data-last-call': 'error',
  'studio/no-import-in-page-function': 'error',
  'studio/no-inline-codec': 'error',
  'studio/no-inline-parameter-types': 'error',
  'studio/no-instanceof': 'error',
  'studio/no-interpolated-json': 'error',
  'studio/no-invisible-spaces': 'error',
  'studio/no-known-value-widening': 'error',
  'studio/no-live-clock-in-effect-tests': 'error',
  'studio/no-long-boolean-expression': 'error',
  'studio/no-loops': 'error',
  'studio/no-manual-effect-error-tag': 'error',
  'studio/no-manual-scope-transfer': 'error',
  // Enabled for source below; a test may take a permit by hand to hold a semaphore while it checks a waiter.
  'studio/no-manual-semaphore-permits': 'off',
  'studio/no-manual-tag-comparison': 'error',
  'studio/no-manual-tagged-construction': 'error',
  'studio/no-module-mocking': 'error',
  // Enabled for tests below; an entry point or a configuration module runs its effect as it loads.
  'studio/no-module-scope-run': 'off',
  'studio/no-mutation': 'error',
  'studio/no-number-constructor': 'error',
  'studio/no-object-parameters': 'error',
  'studio/no-option-in-filter-map': 'error',
  'studio/no-optional-undefined': 'error',
  // Enabled for tests below; only a test opens a `layer(…)` block of `@effect/vitest`.
  'studio/no-per-test-layer-timeout': 'off',
  'studio/no-pipe-flat-map': 'error',
  // Off until the seven inits it reports name their seeds `initial…` or key the child (#603).
  'studio/no-prop-copy-in-init': 'error',
  'studio/no-raw-child-process-spawn': 'error',
  'studio/no-re-export': 'error',
  'studio/no-reduce-accumulator-copy': 'error',
  'studio/no-redundant-suspend': 'error',
  'studio/no-redundant-test-services': 'error',
  'studio/no-reflect-apply': 'error',
  'studio/no-reflect-get': 'error',
  'studio/no-rename-alias': 'error',
  'studio/no-return-ternary': 'error',
  'studio/no-return-type': 'error',
  'studio/no-runtime-typeof': 'error',
  'studio/no-satisfies-without-as-const': 'error',
  // Enabled for tests below; only a test renders a scene.
  'studio/no-scene-start': 'off',
  'studio/no-schema-optional': 'error',
  'studio/no-sensitive-log-annotations': 'error',
  'studio/no-service-constructor-imports': 'error',
  'studio/no-shape-in-symbol-names': 'error',
  // Enabled for tests below; only a test reads the test console.
  'studio/no-shared-console-reads': 'off',
  'studio/no-shared-memory-history': 'error',
  'studio/no-skeleton-components': 'error',
  'studio/no-spread-view-children': 'error',
  // Enabled for source below; the tests' SQLite stand-in for the database implements `atomically` with a transaction.
  'studio/no-sql-transaction': 'off',
  'studio/no-swallowed-config-error': 'error',
  // Enabled for source below; a test or a tool may throw where a foreign API asks for it.
  'studio/no-throw': 'off',
  // Enabled for tests below; source code catches through Effect's typed errors under its own rules.
  'studio/no-try-catch-in-tests': 'off',
  'studio/no-unbound-failure-make': 'error',
  // Enabled for source below; a test builds a pattern from its own data, and a bad one fails the test, not a user.
  'studio/no-unchecked-dynamic-regexp': 'off',
  'studio/no-unknown-assertion-type': 'error',
  'studio/no-unknown-parameters': 'error',
  'studio/no-unknown-returns': 'error',
  'studio/no-unknown-type-aliases': 'error',
  'studio/no-unsafe-dictionary-type': 'error',
  // A byte size becomes a number of bytes for an API that takes one (`studio/no-byte-arithmetic`); the conversion throws
  // only above `Number.MAX_SAFE_INTEGER` bytes (8 PiB), which a size constant or a size bounded with `ByteSize.min`
  // never reaches. A size read from outside goes through `ByteSize.toNumber`, an `Option`.
  'studio/no-unsafe-effect-apis': [
    'error',
    {
      allow: ['ByteSize.toNumberUnsafe'],
    },
  ],
  'studio/no-untyped-option-none-fallback': 'error',
  'studio/no-url-constructor': 'error',
  'studio/no-variadic-callback': 'error',
  // Enabled for tests below; source has no spies to ban.
  'studio/no-vitest-spies': 'off',
  'studio/no-widen-then-assert': 'error',
  'studio/one-component-per-file': 'error',
  'studio/package-layout': 'error',
  'studio/page-placement': 'error',
  'studio/past-tense-messages': 'error',
  'studio/pick-captured-context': 'error',
  'studio/prefer-array-sort-with': 'error',
  'studio/prefer-chai-assert': 'error',
  'studio/prefer-controlled-form-value': 'error',
  'studio/prefer-effect-is-success': 'error',
  'studio/prefer-effect-match': 'error',
  'studio/prefer-flat-map-nullish': 'error',
  'studio/prefer-function-constant': 'error',
  'studio/prefer-kit-form': 'error',
  'studio/prefer-lift-throwable': 'error',
  'studio/prefer-lookup-table': 'error',
  'studio/prefer-match-status': 'error',
  'studio/prefer-mutable-ref-step': 'error',
  'studio/prefer-non-empty-element': 'error',
  'studio/prefer-nullish-predicate': 'error',
  'studio/prefer-number-step': 'error',
  'studio/prefer-pipe': 'error',
  'studio/prefer-predicate-callback': 'error',
  'studio/prefer-predicate-combinators': 'error',
  'studio/prefer-predicate-guard': 'error',
  'studio/prefer-predicate-type': 'error',
  'studio/prefer-record-is-empty': 'error',
  'studio/prefer-string-concat': 'error',
  'studio/prefer-string-match': 'error',
  'studio/prefer-struct-assign': 'error',
  'studio/prefer-studio-select': 'error',
  'studio/prefer-tagged-enum': 'error',
  'studio/prefer-top-level-await': 'error',
  'studio/readonly-types': 'error',
  'studio/redacted-secret-config': 'error',
  'studio/require-block-comments': 'error',
  'studio/require-branded-ids': 'error',
  'studio/require-child-process-force-kill': 'error',
  'studio/require-child-process-stdin': 'error',
  'studio/require-multiline-objects': 'error',
  'studio/require-readable-spacing': 'error',
  'studio/require-safety-comment-for-type-assertion': 'error',
  'studio/require-service-of': 'error',
  'studio/require-unindent': 'error',
  'studio/result-function-name': 'error',
  'studio/router-subscription-in-root': 'error',
  'studio/service-binding-name': 'error',
  // Enabled for tests below.
  'studio/single-top-level-suite': 'off',
  'studio/tagged-error-reason-union': 'error',
  'studio/test-host-beneath-app-layers': 'error',
  'studio/ui-definition-name': 'error',
  'studio/ui-schema-type-name': 'error',
  'studio/view-function-case': 'error',
  'studio/view-function-options': 'error',
  'studio/vitest-environment-first': 'error',
};

/**
 * Where a house rule does not apply, each with its reason.
 */
export const HOUSE_RULE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // Source.
    files: ['src/**'],
    rules: {
      'studio/no-editing-tools-copy': 'error',
      'studio/no-manual-semaphore-permits': 'error',
      'studio/no-sql-transaction': 'error',
      'studio/no-throw': 'error',
      'studio/no-unchecked-dynamic-regexp': 'error',
    },
  },
  {
    // Tests.
    files: ['tests/**'],
    rules: {
      // A suite defines its stand-in components beside the cases that mount them, named for the part they play, not for
      // the suite's module.
      'studio/component-file-kind': 'off',
      'studio/component-name-prefix': 'off',
      'studio/each-object-rows': 'error',
      // A test runs foreign callbacks of its stubs itself and awaits the Worker's Promises; a rejection fails the test.
      'studio/no-detached-effect-run': 'off',
      // A test reads the markup its view rendered, and a browser suite drives the document it mounts in.
      'studio/no-dom-outside-primitives': 'off',
      // An unexpected rejection becomes a defect that fails the test; one the test expects goes through `tryPromise`.
      'studio/no-effect-promise': 'off',
      'studio/no-expected-promise-defect': 'error',
      // A test builds the codec of the one value it encodes or decodes where it reads best.
      'studio/no-inline-codec': 'off',
      'studio/no-module-scope-run': 'error',
      'studio/no-per-test-layer-timeout': 'error',
      'studio/no-scene-start': 'error',
      'studio/no-shared-console-reads': 'error',
      'studio/no-try-catch-in-tests': 'error',
      'studio/no-vitest-spies': 'error',
      // A test host or a stand-in component sits beside the hosts and components of the suite it serves.
      'studio/one-component-per-file': 'off',
      // `studio/no-try-catch-in-tests` bans every `try` in a test, this shape included.
      'studio/prefer-lift-throwable': 'off',
      // Test helpers take fixture ids as literals and brand them where they build the value under test.
      'studio/require-branded-ids': 'off',
      'studio/single-top-level-suite': 'error',
    },
  },
];
