import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The `*Unsafe` APIs that must act outside a runtime everywhere, each with its reason.
 */
const ALLOWED_UNSAFE_APIS: readonly string[] = [
  // The memo map the runtime and the Effect HTTP handlers share exists before either is built.
  'Layer.makeMemoMapUnsafe',
  // A DOM listener offers to its stream's queue during the event's dispatch, outside the stream's fiber, as
  // `Stream.fromEventListener` does (`reportEach` of `@studio/ui`'s event streams).
  'Queue.offerUnsafe',
  // The isolate-wide codec permit exists before any runtime; it is only taken through `withCodecPermit`.
  'Semaphore.makeUnsafe',
];

/**
 * The options of `studio/no-unsafe-effect-apis` for files that may also use the given APIs; an override replaces the
 * options, so each carries the allowances every file has.
 */
const allowing = (...extra: readonly string[]) => {
  return {
    allow: [...ALLOWED_UNSAFE_APIS, ...extra],
  };
};

/**
 * The Studio's house rules (the `studio` plugin, `src/app/studio-plugin.ts`), every one enabled as an error.
 */
export const HOUSE_RULES: NonNullable<OxlintConfig['rules']> = {
  'studio/child-named-messages': 'error',
  'studio/command-in-issuer-file': 'error',
  'studio/component-file-kind': 'error',
  'studio/component-name-prefix': 'error',
  'studio/consistent-service-definition': 'error',
  'studio/effect-fn-span-name': 'error',
  'studio/effect-ui-test-file-kind': 'error',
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
  'studio/no-loops': 'error',
  'studio/no-manual-effect-error-tag': 'error',
  'studio/no-manual-tag-comparison': 'error',
  'studio/no-manual-tagged-construction': 'error',
  'studio/no-module-mocking': 'error',
  'studio/no-mutation': 'error',
  'studio/no-object-parameters': 'error',
  'studio/no-optional-undefined': 'error',
  'studio/no-re-export': 'error',
  'studio/no-reduce-accumulator-copy': 'error',
  'studio/no-redundant-test-services': 'error',
  'studio/no-reflect-apply': 'error',
  'studio/no-reflect-get': 'error',
  'studio/no-return-ternary': 'error',
  'studio/no-return-type': 'error',
  'studio/no-runtime-typeof': 'error',
  'studio/no-service-constructor-imports': 'error',
  'studio/no-shape-in-symbol-names': 'error',
  'studio/no-shared-memory-history': 'error',
  'studio/no-skeleton-components': 'error',
  'studio/no-unknown-assertion-type': 'error',
  'studio/no-unknown-parameters': 'error',
  'studio/no-unknown-returns': 'error',
  'studio/no-unknown-type-aliases': 'error',
  'studio/no-unsafe-dictionary-type': 'error',
  'studio/no-unsafe-effect-apis': ['error', allowing()],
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
    // The polling schedule turns a reading it already took from the clock into a DateTime without reading the clock
    // again; the stand-ins give their placeholder cards a fixed creation instant, with no clock to read.
    files: ['src/features/generations/lib/generation-wait.ts', 'src/features/generations/ui/group-folders/group-folders-stand-in.ts', 'src/features/results/ui/library-images/library-images-stand-in.ts', 'src/pages/groups/group-page/group-page-stand-in.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': ['error', allowing('DateTime.makeUnsafe')],
    },
  },
  {
    // Error bodies are acyclic data without BigInts, which JSON always serializes.
    files: ['src/app/http/error-responses.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': ['error', allowing('HttpServerResponse.jsonUnsafe')],
    },
  },
  {
    // Tests build fixtures at fixed instants, which reads no clock.
    files: ['tests/**'],
    rules: {
      'studio/no-unsafe-effect-apis': ['error', allowing('DateTime.makeUnsafe')],
    },
  },
  {
    // The test clock's `nowUnsafe` answers synchronously from the `Ref` the test owns.
    files: ['tests/app/lib/studio-service.polling-deadline.test.ts', 'tests/app/lib/studio-service.polling-window.test.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': ['error', allowing('Ref.getUnsafe')],
    },
  },
  {
    // A stream's `pull` callback is called by the platform outside any fiber, so it completes the test's `Deferred`
    // directly.
    files: ['tests/features/drafts/api/chat-image-source.lifecycle.test.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': ['error', allowing('Deferred.doneUnsafe')],
    },
  },
  {
    // The tests' `SecureRandom` is the real bytes source, passed as the service's own implementation.
    files: ['tests/helpers/in-memory-ports.ts', 'tests/app/http/page-csp-policy.test.ts'],
    rules: {
      'studio/no-unsafe-effect-apis': ['error', allowing('SecureRandom.randomBytesUnsafe')],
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
      'studio/no-vitest-spies': 'error',
      // A test host or a stand-in component sits beside the hosts and components of the suite it serves.
      'studio/one-component-per-file': 'off',
      // Test helpers take fixture ids as literals and brand them where they build the value under test.
      'studio/require-branded-ids': 'off',
    },
  },
];
