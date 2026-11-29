import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The Studio's house rules (the `studio` plugin, `src/app/studio-plugin.ts`), every one enabled as an error.
 */
export const HOUSE_RULES: NonNullable<OxlintConfig['rules']> = {
  'studio/child-named-messages': 'error',
  'studio/command-in-issuer-file': 'error',
  'studio/component-file-kind': 'error',
  'studio/component-name-prefix': 'error',
  'studio/consistent-service-definition': 'error',
  'studio/declared-dependencies': 'error',
  'studio/effect-fn-span-name': 'error',
  'studio/effect-ui-test-file-kind': 'error',
  'studio/no-array-destructuring': 'error',
  'studio/no-array-filter-map': 'error',
  'studio/no-as-const': 'error',
  'studio/no-catch-cause': 'error',
  'studio/no-chained-type-assertions': 'error',
  'studio/no-changed-after-loaded': 'error',
  'studio/no-conditional-empty-object-spread': 'error',
  'studio/no-detached-effect-run': 'error',
  'studio/no-discarded-option-map': 'error',
  'studio/no-dom-outside-primitives': 'error',
  'studio/no-duration-string': 'error',
  'studio/no-effect-gen-wrapper': 'error',
  'studio/no-effect-promise': 'error',
  'studio/no-effect-run-in-components': 'error',
  'studio/no-encoded-failure-cause': 'error',
  'studio/no-fork-in-layer': 'error',
  'studio/no-immediate-data-last-call': 'error',
  'studio/no-import-in-page-function': 'error',
  'studio/no-inline-codec': 'error',
  'studio/no-inline-parameter-types': 'error',
  'studio/no-instanceof': 'error',
  'studio/no-interpolated-json': 'error',
  'studio/no-known-value-widening': 'error',
  'studio/no-long-boolean-expression': 'error',
  'studio/no-loops': 'error',
  'studio/no-manual-effect-error-tag': 'error',
  'studio/no-manual-tag-comparison': 'error',
  'studio/no-manual-tagged-construction': 'error',
  'studio/no-module-mocking': 'error',
  'studio/no-mutation': 'error',
  'studio/no-object-parameters': 'error',
  'studio/no-optional-undefined': 'error',
  'studio/no-pipe-flat-map': 'error',
  'studio/no-re-export': 'error',
  'studio/no-reduce-accumulator-copy': 'error',
  'studio/no-redundant-test-services': 'error',
  'studio/no-reflect-apply': 'error',
  'studio/no-reflect-get': 'error',
  'studio/no-return-ternary': 'error',
  'studio/no-return-type': 'error',
  'studio/no-runtime-typeof': 'error',
  'studio/no-schema-optional': 'error',
  'studio/no-service-constructor-imports': 'error',
  'studio/no-shape-in-symbol-names': 'error',
  'studio/no-shared-memory-history': 'error',
  'studio/no-skeleton-components': 'error',
  'studio/no-unknown-assertion-type': 'error',
  'studio/no-unknown-parameters': 'error',
  'studio/no-unknown-returns': 'error',
  'studio/no-unknown-type-aliases': 'error',
  'studio/no-unsafe-dictionary-type': 'error',
  // The `*Unsafe` APIs that must act outside a runtime, each with its reason.
  'studio/no-unsafe-effect-apis': [
    'error',
    {
      allow: [
        // A reading the polling schedule already took from the clock, turned into a DateTime without reading the clock again,
        // and the literal timestamps of the stand-ins and test fixtures (`*-stand-in.ts`, `apps/site/tests/helpers`), which are
        // valid by construction.
        'DateTime.makeUnsafe',
        // Error bodies are acyclic data without BigInts, which JSON always serializes.
        'HttpServerResponse.jsonUnsafe',
        // The memo map the runtime and the Effect HTTP handlers share exists before either is built.
        'Layer.makeMemoMapUnsafe',
        // The isolate-wide codec permit exists before any runtime; it is only taken through `withCodecPermit`.
        'Semaphore.makeUnsafe',
        // A DOM listener offers to its stream's queue during the event's dispatch, outside the stream's fiber, as
        // `Stream.fromEventListener` does (`reportEach` of `@studio/ui`'s event streams).
        'Queue.offerUnsafe',
      ],
    },
  ],
  'studio/no-url-constructor': 'error',
  // Enabled for tests below; source has no spies to ban.
  'studio/no-vitest-spies': 'off',
  'studio/no-widen-then-assert': 'error',
  'studio/one-component-per-file': 'error',
  'studio/package-layout': 'error',
  'studio/page-placement': 'error',
  'studio/past-tense-messages': 'error',
  'studio/pick-captured-context': 'error',
  'studio/prefer-chai-assert': 'error',
  'studio/prefer-effect-match': 'error',
  'studio/prefer-function-constant': 'error',
  'studio/prefer-non-empty-element': 'error',
  'studio/prefer-pipe': 'error',
  'studio/prefer-predicate-callback': 'error',
  'studio/prefer-predicate-combinators': 'error',
  'studio/prefer-predicate-guard': 'error',
  'studio/prefer-predicate-type': 'error',
  'studio/prefer-string-concat': 'error',
  'studio/prefer-struct-assign': 'error',
  'studio/readonly-types': 'error',
  'studio/require-block-comments': 'error',
  'studio/require-branded-ids': 'error',
  'studio/require-child-process-force-kill': 'error',
  'studio/require-multiline-objects': 'error',
  'studio/require-readable-spacing': 'error',
  'studio/require-safety-comment-for-type-assertion': 'error',
  'studio/require-service-of': 'error',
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
    files: ['scripts/**', 'tooling/**', 'vite.config.ts'],
    rules: {
      // Local tooling has no application runtime: each script and build step runs its own effects.
      'studio/no-detached-effect-run': 'off',
      'studio/no-effect-promise': 'off',
      // Tooling failures never cross a wire, so their causes may encode.
      'studio/no-encoded-failure-cause': 'off',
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
      // A test runs foreign callbacks of its stubs itself and awaits the Worker's Promises; a rejection fails the test.
      'studio/no-detached-effect-run': 'off',
      // A test reads the markup its view rendered, and a browser suite drives the document it mounts in.
      'studio/no-dom-outside-primitives': 'off',
      // An unexpected rejection becomes a defect that fails the test; one the test expects goes through `tryPromise`.
      'studio/no-effect-promise': 'off',
      // A test builds the codec of the one value it encodes or decodes where it reads best.
      'studio/no-inline-codec': 'off',
      // Fixtures build fixed instants and read test-owned state synchronously.
      'studio/no-unsafe-effect-apis': 'off',
      'studio/no-vitest-spies': 'error',
      // A test host or a stand-in component sits beside the hosts and components of the suite it serves.
      'studio/one-component-per-file': 'off',
      // Test helpers take fixture ids as literals and brand them where they build the value under test.
      'studio/require-branded-ids': 'off',
    },
  },
];
